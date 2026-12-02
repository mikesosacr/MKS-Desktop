use serde_json::{json, Value};
use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tiny_http::{Header, Response, Server, StatusCode};

mod fsapi;
mod sysinfo;
mod admin;

const ROOT: &str = "/home/ubuntu/mks-files";
const TRASH: &str = "/home/ubuntu/mks-files/.Papelera";
const MAX_BODY: u64 = 65536;

fn json_response(body: String, status: u16) -> Response<std::io::Cursor<Vec<u8>>> {
    let header = Header::from_bytes("Content-Type", "application/json; charset=utf-8").unwrap();
    Response::from_string(body).with_status_code(StatusCode(status)).with_header(header)
}

fn reply(value: Value, status: u16) -> Response<std::io::Cursor<Vec<u8>>> {
    json_response(value.to_string(), status)
}

fn decode_component(input: &str) -> Option<String> {
    let bytes = input.as_bytes();
    let mut output = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() { return None; }
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).ok()?;
            output.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            output.push(if bytes[i] == b'+' { b' ' } else { bytes[i] });
            i += 1;
        }
    }
    String::from_utf8(output).ok()
}

fn valid_relative(value: &str) -> Option<PathBuf> {
    // Rust normaliza "." al construir Components; se rechaza de forma textual
    // para mantener el contrato estricto de rutas de la API.
    if value.split('/').any(|part| part == "." || part == "..") {
        return None;
    }
    let path = Path::new(value);
    let mut components = path.components();
    let first = match components.next()? {
        Component::Normal(v) => v.to_str()?,
        _ => return None,
    };
    let allowed = ["Escritorio", "Documentos", "Descargas", "Imágenes", "Música", "Vídeos"];
    if !allowed.contains(&first) { return None; }

    for component in std::iter::once(Component::Normal(std::ffi::OsStr::new(first))).chain(components) {
        match component {
            Component::Normal(v) if !v.to_string_lossy().starts_with('.') => {}
            _ => return None,
        }
    }
    Some(path.to_path_buf())
}

fn requested_path(url: &str) -> Option<PathBuf> {
    let relative = match url.split_once('?').and_then(|(_, q)| {
        q.split('&').find_map(|p| {
            let (k, v) = p.split_once('=')?;
            if k == "path" { Some(v) } else { None }
        })
    }) {
        Some(v) => decode_component(v)?,
        None => String::new(),
    };
    let relative = relative.trim_matches('/');
    if relative.is_empty() { return Some(PathBuf::from(ROOT)); }
    Some(Path::new(ROOT).join(valid_relative(relative)?))
}

fn resolve_existing(relative: &str) -> Result<PathBuf, (&'static str, u16)> {
    let rel = valid_relative(relative).ok_or(("Ruta no permitida", 400))?;
    let root = fs::canonicalize(ROOT).map_err(|_| ("Espacio de archivos no disponible", 500))?;
    let candidate = Path::new(ROOT).join(rel);

    let mut current = PathBuf::from(ROOT);
    for part in Path::new(relative).components() {
        if let Component::Normal(name) = part {
            current.push(name);
            let meta = fs::symlink_metadata(&current).map_err(|_| ("Elemento no disponible", 404))?;
            if meta.file_type().is_symlink() {
                return Err(("No se permiten enlaces simbólicos", 400));
            }
        }
    }

    let canonical = fs::canonicalize(candidate).map_err(|_| ("Elemento no disponible", 404))?;
    if !canonical.starts_with(&root) { return Err(("Ruta fuera del espacio autorizado", 403)); }
    Ok(canonical)
}

fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 180
        && name != "."
        && name != ".."
        && !name.starts_with('.')
        && !name.contains('/')
        && !name.contains('\\')
        && !name.chars().any(|c| c.is_control())
}

fn parent_for(relative: &str) -> Result<(PathBuf, PathBuf), (&'static str, u16)> {
    let rel = valid_relative(relative).ok_or(("Ruta no permitida", 400))?;
    if rel.components().count() < 2 {
        return Err(("No se puede modificar la biblioteca principal", 400));
    }
    let target = resolve_existing(relative)?;
    let root = fs::canonicalize(ROOT).map_err(|_| ("Espacio no disponible", 500))?;
    let parent = target.parent().ok_or(("Carpeta no válida", 400))?.to_path_buf();
    if !parent.starts_with(&root) { return Err(("Ruta fuera del espacio autorizado", 403)); }
    Ok((target, parent))
}

fn create_id() -> String {
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH)
        .unwrap_or_default().as_nanos();
    format!("{:x}", nanos)
}

fn file_action(data: &Value) -> Response<std::io::Cursor<Vec<u8>>> {
    let action = data.get("action").and_then(Value::as_str).unwrap_or("");
    let path = data.get("path").and_then(Value::as_str).unwrap_or("");

    match action {
        "mkdir" => {
            let name = data.get("name").and_then(Value::as_str).unwrap_or("");
            if !valid_name(name) { return reply(json!({"error":"Nombre de carpeta no válido"}), 400); }
            let parent = match resolve_existing(path) {
                Ok(p) if p.is_dir() => p,
                Ok(_) => return reply(json!({"error":"La ubicación no es una carpeta"}), 400),
                Err((e, s)) => return reply(json!({"error":e}), s),
            };
            let root = match fs::canonicalize(ROOT) {
                Ok(p) => p, Err(_) => return reply(json!({"error":"Espacio no disponible"}), 500)
            };
            if !parent.starts_with(&root) { return reply(json!({"error":"Ruta no permitida"}), 403); }
            let dest = parent.join(name);
            if dest.exists() { return reply(json!({"error":"Ya existe un elemento con ese nombre"}), 409); }
            match fs::create_dir(&dest) {
                Ok(()) => reply(json!({"ok":true,"action":"mkdir","name":name}), 200),
                Err(_) => reply(json!({"error":"No se pudo crear la carpeta"}), 403),
            }
        }
        "rename" => {
            let new_name = data.get("new_name").and_then(Value::as_str).unwrap_or("");
            if !valid_name(new_name) { return reply(json!({"error":"Nombre nuevo no válido"}), 400); }
            let (source, parent) = match parent_for(path) {
                Ok(v) => v, Err((e,s)) => return reply(json!({"error":e}), s)
            };
            let dest = parent.join(new_name);
            if dest.exists() { return reply(json!({"error":"Ya existe un elemento con ese nombre"}), 409); }
            match fs::rename(source, dest) {
                Ok(()) => reply(json!({"ok":true,"action":"rename","name":new_name}), 200),
                Err(_) => reply(json!({"error":"No se pudo renombrar el elemento"}), 403),
            }
        }
        "trash" => {
            let (source, _) = match parent_for(path) {
                Ok(v) => v, Err((e,s)) => return reply(json!({"error":e}), s)
            };
            let name = source.file_name().unwrap_or_default().to_string_lossy().into_owned();
            let is_dir = source.is_dir();
            let id = create_id();
            let payload = Path::new(TRASH).join("files").join(&id);
            let info = Path::new(TRASH).join("info").join(format!("{}.json", id));
            let original_path = match source.strip_prefix(ROOT) {
                Ok(p) => p.to_string_lossy().into_owned(),
                Err(_) => return reply(json!({"error":"Ruta no permitida"}), 403),
            };
            if let Err(_) = fs::rename(&source, &payload) {
                return reply(json!({"error":"No se pudo mover el elemento a la Papelera"}), 403);
            }
            let metadata = json!({
                "id":id, "name":name, "original_path":original_path,
                "is_dir":is_dir, "deleted_at":SystemTime::now()
                    .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()
            });
            if fs::write(&info, metadata.to_string()).is_err() {
                let _ = fs::rename(&payload, &source);
                return reply(json!({"error":"No se pudo registrar la Papelera; se intentó devolver el elemento"}), 500);
            }
            reply(json!({"ok":true,"action":"trash","id":id,"name":name}), 200)
        }
        _ => reply(json!({"error":"Acción no permitida"}), 400),
    }
}

fn list_files(url: &str) -> Response<std::io::Cursor<Vec<u8>>> {
    let root = match fs::canonicalize(ROOT) {
        Ok(p) => p, Err(_) => return reply(json!({"error":"No se pudo acceder al espacio de archivos"}), 500)
    };
    let requested = match requested_path(url) {
        Some(p) => p, None => return reply(json!({"error":"Ruta no permitida"}), 400)
    };
    let directory = match fs::canonicalize(&requested) {
        Ok(p) if p.starts_with(&root) && p.is_dir() => p,
        _ => return reply(json!({"error":"Carpeta no disponible"}), 404),
    };
    let entries = match fs::read_dir(&directory) {
        Ok(v) => v, Err(_) => return reply(json!({"error":"No se pudo leer la carpeta"}), 403)
    };
    let mut files = Vec::new();
    for entry in entries.flatten() {
        let ft = match entry.file_type() { Ok(v) => v, Err(_) => continue };
        if ft.is_symlink() { continue; }
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') { continue; }
        let metadata = match entry.metadata() { Ok(v) => v, Err(_) => continue };
        files.push(json!({"name":name,"is_dir":metadata.is_dir(),
            "size":if metadata.is_file(){metadata.len()}else{0}}));
    }
    files.sort_by(|a,b| {
        let ad = a["is_dir"].as_bool().unwrap_or(false);
        let bd = b["is_dir"].as_bool().unwrap_or(false);
        bd.cmp(&ad).then_with(|| a["name"].as_str().unwrap_or("")
            .to_lowercase().cmp(&b["name"].as_str().unwrap_or("").to_lowercase()))
    });
    reply(json!({"path":directory.strip_prefix(&root).unwrap_or(Path::new(""))
        .to_string_lossy(),"files":files}), 200)
}

fn list_trash() -> Response<std::io::Cursor<Vec<u8>>> {
    let dir = Path::new(TRASH).join("info");
    let entries = match fs::read_dir(dir) {
        Ok(v) => v, Err(_) => return reply(json!({"error":"No se pudo leer la Papelera"}), 500)
    };
    let mut items = Vec::new();
    for entry in entries.flatten() {
        if entry.path().extension().and_then(|x| x.to_str()) != Some("json") { continue; }
        if let Ok(text) = fs::read_to_string(entry.path()) {
            if let Ok(value) = serde_json::from_str::<Value>(&text) {
                let id = value["id"].as_str().unwrap_or("");
                if !id.is_empty() && Path::new(TRASH).join("files").join(id).exists() {
                    items.push(value);
                }
            }
        }
    }
    items.sort_by(|a,b| b["deleted_at"].as_u64().unwrap_or(0).cmp(&a["deleted_at"].as_u64().unwrap_or(0)));
    reply(json!({"items":items}), 200)
}

fn restore_trash(data: &Value) -> Response<std::io::Cursor<Vec<u8>>> {
    let id = data.get("id").and_then(Value::as_str).unwrap_or("");
    if id.is_empty() || id.len() > 40 || !id.chars().all(|c| c.is_ascii_hexdigit()) {
        return reply(json!({"error":"Identificador de Papelera no válido"}), 400);
    }
    let info = Path::new(TRASH).join("info").join(format!("{}.json", id));
    let payload = Path::new(TRASH).join("files").join(id);
    let text = match fs::read_to_string(&info) {
        Ok(v) => v, Err(_) => return reply(json!({"error":"Elemento de Papelera no encontrado"}), 404)
    };
    let metadata: Value = match serde_json::from_str(&text) {
        Ok(v) => v, Err(_) => return reply(json!({"error":"Registro de Papelera no válido"}), 500)
    };
    let original = metadata["original_path"].as_str().unwrap_or("");
    let rel = match valid_relative(original) {
        Some(v) if v.components().count() >= 2 => v,
        _ => return reply(json!({"error":"Ubicación original no permitida"}), 403),
    };
    let root = match fs::canonicalize(ROOT) {
        Ok(v) => v, Err(_) => return reply(json!({"error":"Espacio no disponible"}), 500)
    };
    let parent_rel = rel.parent().unwrap_or(Path::new(""));
    let parent = match fs::canonicalize(root.join(parent_rel)) {
        Ok(v) if v.starts_with(&root) && v.is_dir() => v,
        _ => return reply(json!({"error":"La carpeta original ya no existe"}), 409),
    };
    let name = rel.file_name().unwrap_or_default();
    let dest = parent.join(name);
    if dest.exists() { return reply(json!({"error":"Ya existe un elemento con ese nombre; no se sobrescribió"}), 409); }
    if !payload.exists() { return reply(json!({"error":"Contenido de Papelera no encontrado"}), 404); }
    match fs::rename(&payload, &dest) {
        Ok(()) => {
            let _ = fs::remove_file(info);
            reply(json!({"ok":true,"action":"restore","name":name.to_string_lossy()}), 200)
        }
        Err(_) => reply(json!({"error":"No se pudo restaurar el elemento"}), 403),
    }
}


fn delete_trash(data: &Value) -> Response<std::io::Cursor<Vec<u8>>> {
    let id = data.get("id").and_then(Value::as_str).unwrap_or("");
    if id.is_empty() || id.len() > 40 || !id.chars().all(|c| c.is_ascii_hexdigit()) {
        return reply(json!({"error":"Identificador de Papelera no válido"}), 400);
    }
    let info = Path::new(TRASH).join("info").join(format!("{}.json", id));
    let payload = Path::new(TRASH).join("files").join(id);
    if !info.is_file() || !payload.exists() {
        return reply(json!({"error":"Elemento de Papelera no encontrado"}), 404);
    }
    let text = match fs::read_to_string(&info) {
        Ok(v) => v,
        Err(_) => return reply(json!({"error":"No se pudo leer el registro"}), 500)
    };
    let metadata: Value = match serde_json::from_str(&text) {
        Ok(v) => v,
        Err(_) => return reply(json!({"error":"Registro de Papelera no válido"}), 500)
    };
    let name = metadata["name"].as_str()
        .or_else(|| metadata["original_path"].as_str())
        .unwrap_or("Elemento").to_string();
    let result = if payload.is_dir() {
        fs::remove_dir_all(&payload)
    } else {
        fs::remove_file(&payload)
    };
    match result {
        Ok(()) => {
            if let Err(_) = fs::remove_file(&info) {
                return reply(json!({"error":"Contenido eliminado, pero no se pudo retirar su registro"}), 500);
            }
            reply(json!({"ok":true,"action":"delete","name":name}), 200)
        }
        Err(_) => reply(json!({"error":"No se pudo eliminar definitivamente el elemento"}), 403)
    }
}

fn disk_info() -> Response<std::io::Cursor<Vec<u8>>> {
    match Command::new("df").args(["-k", "/"]).output() {
        Ok(result) if result.status.success() => {
            let text = String::from_utf8_lossy(&result.stdout);
            let fields: Vec<&str> = text.lines().last().unwrap_or("").split_whitespace().collect();
            if fields.len() < 6 { return reply(json!({"error":"No se pudo interpretar el almacenamiento"}), 500); }
            reply(json!({"total_kb":fields[1].parse::<u64>().unwrap_or(0),
                "used_kb":fields[2].parse::<u64>().unwrap_or(0),
                "available_kb":fields[3].parse::<u64>().unwrap_or(0),
                "use_percent":fields[4],"mount":fields[5]}), 200)
        }
        _ => reply(json!({"error":"No se pudo leer el almacenamiento"}), 500),
    }
}

fn fs_reply(result: fsapi::ApiResult<Value>) -> Response<std::io::Cursor<Vec<u8>>> {
    match result {
        Ok(value) => reply(value, 200),
        Err((message, status)) => reply(json!({"error": message}), status),
    }
}

fn fs_action(data: &Value) -> Response<std::io::Cursor<Vec<u8>>> {
    let action = data.get("action").and_then(Value::as_str).unwrap_or("");
    let path = data.get("path").and_then(Value::as_str).unwrap_or("");
    let name = data.get("name").and_then(Value::as_str).unwrap_or("");
    let destination = data.get("destination").and_then(Value::as_str).unwrap_or("");
    let content = data.get("content").and_then(Value::as_str).unwrap_or("");
    let result = match action {
        "mkdir" => fsapi::make_directory(path, name),
        "newfile" => fsapi::create_file(path, name, content),
        "rename" => fsapi::rename_item(path, name),
        "copy" => fsapi::copy_item(path, destination),
        "move" => fsapi::move_item(path, destination),
        "write" => fsapi::write_text(path, content),
        "trash" => fsapi::trash_item(path),
        _ => Err(("Acción no permitida.".to_string(), 400)),
    };
    fs_reply(result)
}

fn main() {
    let server = Server::http("127.0.0.1:8766").expect("No se pudo iniciar MKS API");
    println!("MKS API escuchando en 127.0.0.1:8766");
    for mut request in server.incoming_requests() {
        let url = request.url().to_string();
        let method = request.method().as_str().to_string();
        let route = url.split('?').next().unwrap_or("");
        let params = fsapi::query_params(&url);
        let response = match (method.as_str(), route) {
            ("GET", "/api/health") => reply(json!({"service":"mks-api","status":"ok"}), 200),
            ("GET", "/api/system/memory") => match fs::read_to_string("/proc/meminfo") {
                Ok(contents) => {
                    let mut total = 0_u64;
                    let mut available = 0_u64;
                    for line in contents.lines() {
                        if let Some(v) = line.strip_prefix("MemTotal:") {
                            total = v.split_whitespace().next().unwrap_or("0").parse().unwrap_or(0);
                        }
                        if let Some(v) = line.strip_prefix("MemAvailable:") {
                            available = v.split_whitespace().next().unwrap_or("0").parse().unwrap_or(0);
                        }
                    }
                    reply(json!({"total_kb":total,"available_kb":available}), 200)
                }
                Err(_) => reply(json!({"error":"No se pudo leer la memoria"}), 500),
            },
            ("GET", "/api/files") => list_files(&url),
            ("GET", "/api/trash") => list_trash(),
            ("GET", "/api/system/disk") => disk_info(),
            ("GET", "/api/system/info") => fs_reply(sysinfo::info()),
            ("GET", "/api/system/cpu") => fs_reply(sysinfo::cpu_usage()),
            ("GET", "/api/system/network") => fs_reply(sysinfo::network()),
            ("GET", "/api/system/audio") => fs_reply(sysinfo::audio()),
            ("GET", "/api/system/processes") => fs_reply(sysinfo::processes(25)),
            ("GET", "/api/system/filesystems") => fs_reply(sysinfo::filesystems()),
            ("GET", "/api/system/users") => fs_reply(sysinfo::users()),
            ("GET", "/api/system/apps") => fs_reply(sysinfo::apps()),
            ("GET", route) if route.starts_with("/api/system/app-icon/") => {
                let raw = &route["/api/system/app-icon/".len()..];
                let id = decode_component(raw).unwrap_or_default();
                match sysinfo::app_icon(&id) {
                    Ok((bytes, mime)) => {
                        let header = Header::from_bytes("Content-Type", mime).unwrap();
                        Response::from_data(bytes)
                            .with_status_code(StatusCode(200))
                            .with_header(header)
                    }
                    Err((message, status)) => reply(json!({"error": message}), status),
                }
            }
            ("GET", "/api/admin/users") => fs_reply(admin::list_users()),
            ("POST", "/api/admin/users") => {
                let mut body = String::new();
                let read_result = request.as_reader().take(MAX_BODY + 1).read_to_string(&mut body);
                match read_result {
                    Ok(_) if body.len() <= MAX_BODY as usize => match serde_json::from_str::<Value>(&body) {
                        Ok(data) if data.is_object() => fs_reply(admin::create_user(&data)),
                        _ => reply(json!({"error":"JSON no válido"}), 400),
                    },
                    _ => reply(json!({"error":"Solicitud demasiado grande o ilegible"}), 413),
                }
            }
            ("POST", "/api/admin/users/admin") => {
                let mut body = String::new();
                let read_result = request.as_reader().take(MAX_BODY + 1).read_to_string(&mut body);
                match read_result {
                    Ok(_) if body.len() <= MAX_BODY as usize => match serde_json::from_str::<Value>(&body) {
                        Ok(data) if data.is_object() => fs_reply(admin::set_admin(&data)),
                        _ => reply(json!({"error":"JSON no válido"}), 400),
                    },
                    _ => reply(json!({"error":"Solicitud demasiado grande o ilegible"}), 413),
                }
            }
            ("POST", "/api/admin/users/delete") => {
                let mut body = String::new();
                let read_result = request.as_reader().take(MAX_BODY + 1).read_to_string(&mut body);
                match read_result {
                    Ok(_) if body.len() <= MAX_BODY as usize => match serde_json::from_str::<Value>(&body) {
                        Ok(data) if data.is_object() => fs_reply(admin::delete_user(&data)),
                        _ => reply(json!({"error":"JSON no válido"}), 400),
                    },
                    _ => reply(json!({"error":"Solicitud demasiado grande o ilegible"}), 413),
                }
            }
            ("GET", "/api/system/performance") => fs_reply(sysinfo::performance()),
            ("GET", "/api/fs/list") => {
                let path = fsapi::param(&params, "path").unwrap_or("/");
                let sort = fsapi::param(&params, "sort").unwrap_or("name");
                let order = fsapi::param(&params, "order").unwrap_or("asc");
                fs_reply(fsapi::list(path, sort, order))
            }
            ("GET", "/api/fs/file") => {
                let path = fsapi::param(&params, "path").unwrap_or("");
                fs_reply(fsapi::read_text(path))
            }
            ("GET", "/api/fs/search") => {
                let path = fsapi::param(&params, "path").unwrap_or("/");
                let query = fsapi::param(&params, "q").unwrap_or("");
                fs_reply(fsapi::search(path, query))
            }
            ("GET", "/api/fs/disks") => fs_reply(fsapi::disks()),
            ("GET", "/api/fs/trash") => fs_reply(fsapi::list_trash()),
            ("GET", "/api/fs/download") => {
                let path = fsapi::param(&params, "path").unwrap_or("");
                match fsapi::prepare_download(path) {
                    Ok((bytes, content_type, name)) => {
                        let type_header = Header::from_bytes("Content-Type", content_type.as_bytes())
                            .unwrap_or_else(|_| Header::from_bytes("Content-Type", &b"application/octet-stream"[..]).unwrap());
                        let disposition = format!("attachment; filename=\"{}\"", name.replace('"', ""));
                        let disposition_header = Header::from_bytes("Content-Disposition", disposition.as_bytes())
                            .unwrap_or_else(|_| Header::from_bytes("Content-Disposition", &b"attachment"[..]).unwrap());
                        Response::from_data(bytes)
                            .with_status_code(StatusCode(200))
                            .with_header(type_header)
                            .with_header(disposition_header)
                    }
                    Err((message, status)) => reply(json!({"error": message}), status),
                }
            }
            ("POST", "/api/fs/action") => {
                let mut body = String::new();
                let read_result = request.as_reader().take(MAX_BODY + 1).read_to_string(&mut body);
                match read_result {
                    Ok(_) if body.len() <= MAX_BODY as usize => match serde_json::from_str::<Value>(&body) {
                        Ok(data) if data.is_object() => fs_action(&data),
                        _ => reply(json!({"error":"JSON no válido"}), 400),
                    },
                    _ => reply(json!({"error":"Solicitud demasiado grande o ilegible"}), 413),
                }
            }
            ("POST", "/api/fs/trash/restore") | ("POST", "/api/fs/trash/delete") => {
                let mut body = String::new();
                let read_result = request.as_reader().take(MAX_BODY + 1).read_to_string(&mut body);
                match read_result {
                    Ok(_) if body.len() <= MAX_BODY as usize => match serde_json::from_str::<Value>(&body) {
                        Ok(data) if data.is_object() => {
                            let id = data.get("id").and_then(Value::as_str).unwrap_or("");
                            if route == "/api/fs/trash/restore" {
                                fs_reply(fsapi::restore_trash(id))
                            } else {
                                fs_reply(fsapi::delete_trash(id))
                            }
                        }
                        _ => reply(json!({"error":"JSON no válido"}), 400),
                    },
                    _ => reply(json!({"error":"Solicitud demasiado grande o ilegible"}), 413),
                }
            }
            ("POST", "/api/files/action") | ("POST", "/api/trash/restore") | ("POST", "/api/trash/delete") => {
                let mut body = String::new();
                let read_result = request.as_reader().take(MAX_BODY + 1).read_to_string(&mut body);
                match read_result {
                    Ok(_) if body.len() <= MAX_BODY as usize => match serde_json::from_str::<Value>(&body) {
                        Ok(data) if data.is_object() => {
                            if route == "/api/files/action" { file_action(&data) } else if route == "/api/trash/restore" { restore_trash(&data) } else { delete_trash(&data) }
                        }
                        _ => reply(json!({"error":"JSON no válido"}), 400),
                    },
                    _ => reply(json!({"error":"Solicitud demasiado grande o ilegible"}), 413),
                }
            }
            _ => reply(json!({"error":"Ruta no disponible"}), 404),
        };
        let _ = request.respond(response);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_approved_library_roots() {
        assert!(valid_relative("Documentos").is_some());
        assert!(valid_relative("Documentos/Informes").is_some());
        assert!(valid_relative("Imágenes/2026").is_some());
        assert!(valid_relative("etc").is_none());
        assert!(valid_relative("../etc").is_none());
        assert!(valid_relative("/etc").is_none());
        assert!(valid_relative("Documentos/../../etc").is_none());
    }

    #[test]
    fn rejects_hidden_components_and_parent_segments() {
        assert!(valid_relative("Documentos/.oculto").is_none());
        assert!(valid_relative("Documentos/..").is_none());
        assert!(valid_relative("Documentos/./Informes").is_none());
    }

    #[test]
    fn requested_path_rejects_encoded_traversal() {
        assert!(requested_path("/api/files?path=Documentos/%2E%2E/%2E%2E/etc").is_none());
        assert!(requested_path("/api/files?path=Documentos/Informes").is_some());
    }

    #[test]
    fn validates_user_visible_names() {
        assert!(valid_name("archivo.txt"));
        assert!(valid_name("Informe 2026"));
        assert!(!valid_name(""));
        assert!(!valid_name("."));
        assert!(!valid_name(".."));
        assert!(!valid_name(".oculto"));
        assert!(!valid_name("carpeta/hijo"));
        assert!(!valid_name("carpeta\\hijo"));
        assert!(!valid_name("archivo\n.txt"));
        assert!(!valid_name(&"a".repeat(181)));
    }

    #[test]
    fn decodes_percent_encoding_without_panicking() {
        assert_eq!(decode_component("Documentos%20MKS").as_deref(), Some("Documentos MKS"));
        assert!(decode_component("%ZZ").is_none());
        assert!(decode_component("%A").is_none());
    }
}
