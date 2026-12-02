use serde_json::{json, Value};
use std::fs;
use std::io::{Read, Write};
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

/// Raíz de la papelera propia de MKS. Conserva la ruta original de cada
/// elemento para poder restaurarlo exactamente donde estaba.
pub const TRASH_ROOT: &str = "/home/ubuntu/.local/share/mks-desktop/trash";
const MAX_TEXT_READ: u64 = 1_048_576;
const MAX_TEXT_WRITE: u64 = 2_097_152;
const MAX_DOWNLOAD: u64 = 104_857_600;
const SEARCH_DEPTH: usize = 6;
const SEARCH_LIMIT: usize = 300;
const SEARCH_MAX_DIRS: usize = 4000;
/// Pseudo-sistemas de archivos: no tienen contenido de usuario y pueden
/// bloquearse o contener datos efímeros; se excluyen del Explorador.
const DENIED_ROOTS: [&str; 3] = ["/proc", "/sys", "/dev"];

pub type ApiResult<T> = Result<T, (String, u16)>;

fn fail(message: impl Into<String>, code: u16) -> (String, u16) {
    (message.into(), code)
}

pub fn decode_component(input: &str) -> Option<String> {
    let bytes = input.as_bytes();
    let mut output = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return None;
            }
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

/// Extrae parámetros de consulta con decodificación porcentual.
pub fn query_params(url: &str) -> Vec<(String, String)> {
    let query = url.split_once('?').map(|(_, q)| q).unwrap_or("");
    let mut params = Vec::new();
    for pair in query.split('&') {
        if pair.is_empty() {
            continue;
        }
        let (key, value) = match pair.split_once('=') {
            Some((k, v)) => (k, v),
            None => (pair, ""),
        };
        let key = decode_component(key).unwrap_or_else(|| key.to_string());
        let value = decode_component(value).unwrap_or_else(|| value.to_string());
        params.push((key, value));
    }
    params
}

pub fn param<'a>(params: &'a [(String, String)], name: &str) -> Option<&'a str> {
    params
        .iter()
        .find(|(key, _)| key == name)
        .map(|(_, value)| value.as_str())
}

fn denied(path: &Path) -> bool {
    let text = path.to_string_lossy();
    DENIED_ROOTS
        .iter()
        .any(|root| text == *root || text.starts_with(&format!("{}/", root)))
}

fn current_uid() -> u32 {
    static UID: OnceLock<u32> = OnceLock::new();
    *UID.get_or_init(|| {
        fs::read_to_string("/proc/self/status")
            .ok()
            .and_then(|status| {
                status.lines().find_map(|line| {
                    line.strip_prefix("Uid:")
                        .and_then(|rest| rest.split_whitespace().next())
                        .and_then(|uid| uid.parse().ok())
                })
            })
            .unwrap_or(0)
    })
}

/// Determina si el proceso puede escribir en la entrada según uid y modo.
fn writable(metadata: &fs::Metadata, is_dir: bool) -> bool {
    let mode = metadata.mode();
    let uid = metadata.uid();
    if uid == current_uid() {
        let bit = if is_dir { 0o300 } else { 0o200 };
        return mode & bit != 0;
    }
    let other = if is_dir { 0o020 } else { 0o002 };
    mode & other != 0
}

fn mtime_seconds(metadata: &fs::Metadata) -> i64 {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0)
}

fn extension(name: &str) -> String {
    match name.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() && !ext.is_empty() && ext.len() <= 12 => {
            ext.to_ascii_lowercase()
        }
        _ => String::new(),
    }
}

/// Resuelve una ruta existente dentro del sistema de archivos real.
pub fn resolve_existing(raw: &str) -> ApiResult<PathBuf> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(PathBuf::from("/"));
    }
    let candidate = Path::new(trimmed);
    let absolute = if candidate.is_absolute() {
        candidate.to_path_buf()
    } else {
        Path::new("/").join(candidate)
    };
    let canonical = fs::canonicalize(&absolute)
        .map_err(|error| fail(format!("No se pudo acceder a la ruta: {}", error), 404))?;
    if denied(&canonical) {
        return Err(fail(
            "Esta ruta del sistema no está disponible en el Explorador.",
            403,
        ));
    }
    Ok(canonical)
}

/// Valida un nombre simple (sin separadores ni ruta de escape).
pub fn valid_name(name: &str) -> ApiResult<String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(fail("El nombre no puede estar vacío.", 400));
    }
    if trimmed.len() > 180 {
        return Err(fail("El nombre es demasiado largo.", 400));
    }
    if trimmed == "." || trimmed == ".." {
        return Err(fail("Nombre de archivo no válido.", 400));
    }
    if trimmed.contains('/') || trimmed.contains('\\') {
        return Err(fail("El nombre no puede contener separadores.", 400));
    }
    if trimmed.chars().any(|character| character.is_control()) {
        return Err(fail("El nombre contiene caracteres no permitidos.", 400));
    }
    Ok(trimmed.to_string())
}

fn entry_value(directory: &Path, metadata: &fs::Metadata, name: &str, is_symlink: bool) -> Value {
    let is_dir = metadata.is_dir();
    json!({
        "name": name,
        "path": directory.join(name).to_string_lossy(),
        "is_dir": is_dir,
        "is_symlink": is_symlink,
        "size": if is_dir { Value::Null } else { json!(metadata.len()) },
        "mtime": mtime_seconds(metadata),
        "mode": format!("{:o}", metadata.mode() & 0o777),
        "ext": extension(name),
        "writable": writable(metadata, is_dir),
    })
}

/// Lista el contenido real de un directorio.
pub fn list(raw_path: &str, sort: &str, order: &str) -> ApiResult<Value> {
    let directory = resolve_existing(raw_path)?;
    if !directory.is_dir() {
        return Err(fail("La ruta no es una carpeta.", 400));
    }
    let entries = fs::read_dir(&directory).map_err(|error| fail(format!("No se pudo leer la carpeta: {}", error), 403))?;
    let mut values = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let path = entry.path();
        let metadata = match fs::symlink_metadata(&path) {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        let is_symlink = metadata.file_type().is_symlink();
        if is_symlink {
            // Los enlaces se muestran con su destino resuelto cuando es posible.
            match fs::metadata(&path) {
                Ok(target) => values.push(entry_value(&directory, &target, &name, true)),
                Err(_) => continue,
            }
        } else {
            values.push(entry_value(&directory, &metadata, &name, false));
        }
    }
    let descending = order.eq_ignore_ascii_case("desc");
    values.sort_by(|a, b| {
        let a_dir = a["is_dir"].as_bool().unwrap_or(false);
        let b_dir = b["is_dir"].as_bool().unwrap_or(false);
        let primary = match sort {
            "size" => a["size"].as_u64().unwrap_or(0).cmp(&b["size"].as_u64().unwrap_or(0)),
            "mtime" => a["mtime"].as_i64().unwrap_or(0).cmp(&b["mtime"].as_i64().unwrap_or(0)),
            _ => a["name"]
                .as_str()
                .unwrap_or("")
                .to_lowercase()
                .cmp(&b["name"].as_str().unwrap_or("").to_lowercase()),
        };
        let dirs = b_dir.cmp(&a_dir);
        let result = dirs.then(primary);
        if descending {
            result.reverse()
        } else {
            result
        }
    });
    let parent = directory
        .parent()
        .map(|path| path.to_string_lossy().into_owned())
        .unwrap_or_else(|| "/".to_string());
    Ok(json!({
        "path": directory.to_string_lossy(),
        "parent": parent,
        "count": values.len(),
        "entries": values,
    }))
}

/// Lee un archivo de texto para el visor/editor integrado.
pub fn read_text(raw_path: &str) -> ApiResult<Value> {
    let path = resolve_existing(raw_path)?;
    let metadata = fs::metadata(&path).map_err(|error| fail(format!("No se pudo leer el archivo: {}", error), 403))?;
    if metadata.is_dir() {
        return Err(fail("La ruta es una carpeta.", 400));
    }
    if metadata.len() > MAX_TEXT_READ {
        return Ok(json!({
            "path": path.to_string_lossy(),
            "name": path.file_name().unwrap_or_default().to_string_lossy(),
            "size": metadata.len(),
            "binary": true,
            "too_large": true,
            "content": "",
        }));
    }
    let mut bytes = Vec::new();
    fs::File::open(&path)
        .and_then(|mut file| file.read_to_end(&mut bytes))
        .map_err(|error| fail(format!("No se pudo leer el archivo: {}", error), 403))?;
    let binary = bytes.contains(&0);
    let content = if binary {
        String::new()
    } else {
        String::from_utf8_lossy(&bytes).into_owned()
    };
    Ok(json!({
        "path": path.to_string_lossy(),
        "name": path.file_name().unwrap_or_default().to_string_lossy(),
        "size": metadata.len(),
        "binary": binary,
        "too_large": false,
        "content": content,
        "mtime": mtime_seconds(&metadata),
    }))
}

/// Prepara una descarga binaria devolvendo (bytes, content-type, nombre).
pub fn prepare_download(raw_path: &str) -> ApiResult<(Vec<u8>, &'static str, String)> {
    let path = resolve_existing(raw_path)?;
    let metadata = fs::metadata(&path).map_err(|error| fail(format!("No se pudo leer el archivo: {}", error), 403))?;
    if metadata.is_dir() {
        return Err(fail("No se puede descargar una carpeta.", 400));
    }
    if metadata.len() > MAX_DOWNLOAD {
        return Err(fail("El archivo supera el límite de descarga.", 413));
    }
    let bytes = fs::read(&path).map_err(|error| fail(format!("No se pudo leer el archivo: {}", error), 403))?;
    let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let content_type = match extension(&name).as_str() {
        "txt" | "md" | "log" | "csv" | "json" | "yaml" | "yml" | "toml" | "ini" | "conf" => "text/plain; charset=utf-8",
        "html" | "htm" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" | "mjs" | "cjs" => "text/javascript; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "pdf" => "application/pdf",
        "zip" => "application/zip",
        "gz" | "tar" => "application/octet-stream",
        _ => "application/octet-stream",
    };
    Ok((bytes, content_type, name))
}

/// Guarda contenido de texto en disco de forma atómica.
pub fn write_text(raw_path: &str, content: &str) -> ApiResult<Value> {
    if content.len() as u64 > MAX_TEXT_WRITE {
        return Err(fail("El contenido supera el tamaño máximo permitido.", 413));
    }
    let path = resolve_existing(raw_path)?;
    if path.is_dir() {
        return Err(fail("La ruta es una carpeta.", 400));
    }
    let parent = path
        .parent()
        .ok_or_else(|| fail("Ruta no válida.", 400))?
        .to_path_buf();
    let temporary = parent.join(format!(
        ".mks-tmp-{}",
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0)
    ));
    {
        let mut file = fs::File::create(&temporary)
            .map_err(|error| fail(format!("No se pudo guardar el archivo: {}", error), 403))?;
        file.write_all(content.as_bytes())
            .map_err(|error| fail(format!("No se pudo guardar el archivo: {}", error), 403))?;
        file.sync_all().ok();
    }
    fs::rename(&temporary, &path).map_err(|error| {
        let _ = fs::remove_file(&temporary);
        fail(format!("No se pudo guardar el archivo: {}", error), 403)
    })?;
    Ok(json!({"ok": true, "path": path.to_string_lossy(), "bytes": content.len()}))
}

/// Crea una carpeta dentro de `parent_path`.
pub fn make_directory(parent_path: &str, name: &str) -> ApiResult<Value> {
    let parent = resolve_existing(parent_path)?;
    if !parent.is_dir() {
        return Err(fail("La ubicación no es una carpeta.", 400));
    }
    let name = valid_name(name)?;
    let destination = parent.join(&name);
    if destination.exists() {
        return Err(fail("Ya existe un elemento con ese nombre.", 409));
    }
    fs::create_dir(&destination)
        .map_err(|error| fail(format!("No se pudo crear la carpeta: {}", error), 403))?;
    Ok(json!({"ok": true, "path": destination.to_string_lossy(), "name": name}))
}

/// Crea un archivo vacío dentro de `parent_path`.
pub fn create_file(parent_path: &str, name: &str, content: &str) -> ApiResult<Value> {
    let parent = resolve_existing(parent_path)?;
    if !parent.is_dir() {
        return Err(fail("La ubicación no es una carpeta.", 400));
    }
    let name = valid_name(name)?;
    let destination = parent.join(&name);
    if destination.exists() {
        return Err(fail("Ya existe un elemento con ese nombre.", 409));
    }
    fs::write(&destination, content.as_bytes())
        .map_err(|error| fail(format!("No se pudo crear el archivo: {}", error), 403))?;
    Ok(json!({"ok": true, "path": destination.to_string_lossy(), "name": name}))
}

/// Renombra un elemento conservando su ubicación.
pub fn rename_item(raw_path: &str, new_name: &str) -> ApiResult<Value> {
    let path = resolve_existing(raw_path)?;
    let new_name = valid_name(new_name)?;
    let parent = path
        .parent()
        .ok_or_else(|| fail("Ruta no válida.", 400))?
        .to_path_buf();
    let destination = parent.join(&new_name);
    if destination == path {
        return Ok(json!({"ok": true, "path": destination.to_string_lossy(), "name": new_name}));
    }
    if destination.exists() {
        return Err(fail("Ya existe un elemento con ese nombre.", 409));
    }
    fs::rename(&path, &destination)
        .map_err(|error| fail(format!("No se pudo renombrar: {}", error), 403))?;
    Ok(json!({"ok": true, "path": destination.to_string_lossy(), "name": new_name}))
}

fn copy_recursive(source: &Path, destination: &Path) -> Result<(), String> {
    let metadata = fs::symlink_metadata(source).map_err(|error| error.to_string())?;
    if metadata.file_type().is_symlink() {
        let target = fs::read_link(source).map_err(|error| error.to_string())?;
        std::os::unix::fs::symlink(target, destination).map_err(|error| error.to_string())?;
        return Ok(());
    }
    if metadata.is_dir() {
        fs::create_dir_all(destination).map_err(|error| error.to_string())?;
        for entry in fs::read_dir(source).map_err(|error| error.to_string())?.flatten() {
            let from = entry.path();
            let to = destination.join(entry.file_name());
            copy_recursive(&from, &to)?;
        }
        Ok(())
    } else {
        fs::copy(source, destination)
            .map(|_| ())
            .map_err(|error| error.to_string())
    }
}

/// Copia un elemento dentro de una carpeta destino.
pub fn copy_item(raw_source: &str, raw_destination: &str) -> ApiResult<Value> {
    let source = resolve_existing(raw_source)?;
    let destination = resolve_existing(raw_destination)?;
    if !destination.is_dir() {
        return Err(fail("El destino no es una carpeta.", 400));
    }
    let name = source
        .file_name()
        .ok_or_else(|| fail("Ruta no válida.", 400))?
        .to_string_lossy()
        .into_owned();
    let target = destination.join(&name);
    if target.exists() {
        return Err(fail("Ya existe un elemento con ese nombre en el destino.", 409));
    }
    copy_recursive(&source, &target).map_err(|error| fail(format!("No se pudo copiar: {}", error), 403))?;
    Ok(json!({"ok": true, "path": target.to_string_lossy()}))
}

/// Mueve un elemento dentro de una carpeta destino.
pub fn move_item(raw_source: &str, raw_destination: &str) -> ApiResult<Value> {
    let source = resolve_existing(raw_source)?;
    let destination = resolve_existing(raw_destination)?;
    if !destination.is_dir() {
        return Err(fail("El destino no es una carpeta.", 400));
    }
    let name = source
        .file_name()
        .ok_or_else(|| fail("Ruta no válida.", 400))?
        .to_string_lossy()
        .into_owned();
    let target = destination.join(&name);
    if target == source {
        return Ok(json!({"ok": true, "path": target.to_string_lossy()}));
    }
    if target.exists() {
        return Err(fail("Ya existe un elemento con ese nombre en el destino.", 409));
    }
    if fs::rename(&source, &target).is_ok() {
        return Ok(json!({"ok": true, "path": target.to_string_lossy()}));
    }
    // Sistemas de archivos distintos: se copia y se elimina el original.
    copy_recursive(&source, &target).map_err(|error| fail(format!("No se pudo mover: {}", error), 403))?;
    if source.is_dir() {
        fs::remove_dir_all(&source).ok();
    } else {
        fs::remove_file(&source).ok();
    }
    Ok(json!({"ok": true, "path": target.to_string_lossy()}))
}

/// Búsqueda recursiva en anchura con límites de resultados, profundidad y
/// directorios pesados excluidos para mantener la respuesta ágil.
pub fn search(root_path: &str, query: &str) -> ApiResult<Value> {
    let root = resolve_existing(root_path)?;
    if !root.is_dir() {
        return Err(fail("La ruta no es una carpeta.", 400));
    }
    let needle = query.trim().to_lowercase();
    if needle.is_empty() {
        return Ok(json!({"results": [], "truncated": false}));
    }
    let denylist = [
        "Maildir", "node_modules", ".npm", ".cache", ".cargo", ".local",
        "target", ".git", ".android", "go", "backups", "__pycache__",
    ];
    let mut results: Vec<Value> = Vec::new();
    let mut truncated = false;
    let mut visited_dirs: usize = 0;
    let mut queue: std::collections::VecDeque<(PathBuf, usize)> = std::collections::VecDeque::new();
    queue.push_back((root.clone(), 0usize));
    while let Some((directory, depth)) = queue.pop_front() {
        if results.len() >= SEARCH_LIMIT || visited_dirs >= SEARCH_MAX_DIRS || depth > SEARCH_DEPTH {
            if results.len() >= SEARCH_LIMIT {
                truncated = true;
            }
            break;
        }
        visited_dirs += 1;
        let entries = match fs::read_dir(&directory) {
            Ok(entries) => entries,
            Err(_) => continue,
        };
        let mut children: Vec<(PathBuf, bool)> = Vec::new();
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            let path = entry.path();
            let is_dir = fs::metadata(&path).map(|metadata| metadata.is_dir()).unwrap_or(false);
            if name.to_lowercase().contains(&needle) {
                results.push(json!({
                    "name": name,
                    "path": path.to_string_lossy(),
                    "is_dir": is_dir,
                    "parent": directory.to_string_lossy(),
                }));
            }
            children.push((path, is_dir));
        }
        if depth + 1 > SEARCH_DEPTH {
            continue;
        }
        // La anchura garantiza que los resultados superficiales aparezcan primero.
        for (path, is_dir) in children {
            if !is_dir {
                continue;
            }
            let label = path
                .file_name()
                .map(|value| value.to_string_lossy().into_owned())
                .unwrap_or_default();
            if denylist.contains(&label.as_str()) {
                continue;
            }
            let canonical = fs::canonicalize(&path).unwrap_or_else(|_| path.clone());
            if denied(&canonical) {
                continue;
            }
            queue.push_back((path, depth + 1));
        }
    }
    Ok(json!({"results": results, "truncated": truncated}))
}

fn trash_dirs() -> (PathBuf, PathBuf) {
    let root = PathBuf::from(TRASH_ROOT);
    (root.join("files"), root.join("info"))
}

fn create_id() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0)
        .to_string()
}

/// Mueve un elemento a la papelera de MKS conservando su ruta original.
pub fn trash_item(raw_path: &str) -> ApiResult<Value> {
    let source = resolve_existing(raw_path)?;
    let (files, info) = trash_dirs();
    fs::create_dir_all(&files).map_err(|error| fail(format!("No se pudo preparar la Papelera: {}", error), 500))?;
    fs::create_dir_all(&info).map_err(|error| fail(format!("No se pudo preparar la Papelera: {}", error), 500))?;
    let id = create_id();
    let payload = files.join(&id);
    let name = source
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    let is_dir = source.is_dir();
    fs::rename(&source, &payload).map_err(|error| fail(format!("No se pudo mover a la Papelera: {}", error), 403))?;
    let metadata = json!({
        "id": id,
        "name": name,
        "original_path": source.to_string_lossy(),
        "is_dir": is_dir,
        "deleted_at": SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_secs())
            .unwrap_or(0),
    });
    if let Err(error) = fs::write(info.join(format!("{}.json", id)), metadata.to_string()) {
        let _ = fs::rename(&payload, &source);
        return Err(fail(format!("No se pudo registrar la Papelera: {}", error), 500));
    }
    Ok(json!({"ok": true, "id": id, "name": name, "original_path": source.to_string_lossy()}))
}

/// Lista el contenido de la papelera.
pub fn list_trash() -> ApiResult<Value> {
    let (_, info) = trash_dirs();
    let mut items = Vec::new();
    if let Ok(entries) = fs::read_dir(&info) {
        for entry in entries.flatten() {
            if entry.path().extension().and_then(|value| value.to_str()) != Some("json") {
                continue;
            }
            if let Ok(text) = fs::read_to_string(entry.path()) {
                if let Ok(value) = serde_json::from_str::<Value>(&text) {
                    let id = value["id"].as_str().unwrap_or("");
                    if !id.is_empty() {
                        items.push(value);
                    }
                }
            }
        }
    }
    items.sort_by(|a, b| {
        b["deleted_at"]
            .as_u64()
            .unwrap_or(0)
            .cmp(&a["deleted_at"].as_u64().unwrap_or(0))
    });
    Ok(json!({"items": items}))
}

/// Restaura un elemento de la papelera a su ruta original.
pub fn restore_trash(id: &str) -> ApiResult<Value> {
    validate_id(id)?;
    let (files, info) = trash_dirs();
    let metadata_path = info.join(format!("{}.json", id));
    let text = fs::read_to_string(&metadata_path)
        .map_err(|_| fail("Elemento de Papelera no encontrado.", 404))?;
    let metadata: Value = serde_json::from_str(&text)
        .map_err(|_| fail("Registro de Papelera no válido.", 500))?;
    let original = metadata["original_path"].as_str().unwrap_or("");
    let target = PathBuf::from(original);
    let parent = target
        .parent()
        .ok_or_else(|| fail("Ubicación original no válida.", 403))?
        .to_path_buf();
    if !parent.is_dir() {
        return Err(fail(
            "La carpeta original ya no existe. Restaura el elemento manualmente.",
            409,
        ));
    }
    if target.exists() {
        return Err(fail(
            "Ya existe un elemento con ese nombre; no se sobrescribió.",
            409,
        ));
    }
    let payload = files.join(id);
    fs::rename(&payload, &target).map_err(|error| fail(format!("No se pudo restaurar: {}", error), 403))?;
    fs::remove_file(&metadata_path).ok();
    Ok(json!({"ok": true, "path": target.to_string_lossy()}))
}

/// Elimina definitivamente un elemento de la papelera.
pub fn delete_trash(id: &str) -> ApiResult<Value> {
    validate_id(id)?;
    let (files, info) = trash_dirs();
    let metadata_path = info.join(format!("{}.json", id));
    let payload = files.join(id);
    if !metadata_path.is_file() || !payload.exists() {
        return Err(fail("Elemento de Papelera no encontrado.", 404));
    }
    let result = if payload.is_dir() {
        fs::remove_dir_all(&payload)
    } else {
        fs::remove_file(&payload)
    };
    result.map_err(|error| fail(format!("No se pudo eliminar: {}", error), 403))?;
    fs::remove_file(&metadata_path)
        .map_err(|error| fail(format!("Contenido eliminado, pero no se pudo retirar el registro: {}", error), 500))?;
    Ok(json!({"ok": true, "id": id}))
}

fn validate_id(id: &str) -> ApiResult<()> {
    if id.is_empty() || id.len() > 40 || !id.chars().all(|character| character.is_ascii_hexdigit()) {
        return Err(fail("Identificador de Papelera no válido.", 400));
    }
    Ok(())
}

/// Devuelve las rutas de las unidades montadas accesibles.
pub fn disks() -> ApiResult<Value> {
    let mut mounts = Vec::new();
    if let Ok(text) = fs::read_to_string("/proc/mounts") {
        for line in text.lines() {
            let fields: Vec<&str> = line.split_whitespace().collect();
            if fields.len() < 3 {
                continue;
            }
            let mount = fields[1];
            let fs_type = fields[2];
            if !matches!(
                fs_type,
                "ext4" | "ext3" | "xfs" | "btrfs" | "vfat" | "ntfs" | "fuseblk" | "zfs" | "overlay"
            ) {
                continue;
            }
            if mount.starts_with("/proc") || mount.starts_with("/sys") || mount.starts_with("/dev") {
                continue;
            }
            if mounts.iter().any(|existing: &Value| {
                existing["mount"].as_str().unwrap_or("") == mount
            }) {
                continue;
            }
            let path = PathBuf::from(mount);
            let metadata = match fs::metadata(&path) {
                Ok(metadata) => metadata,
                Err(_) => continue,
            };
            if !metadata.is_dir() {
                continue;
            }
            // Se comprueba el acceso real de lectura: el servicio corre como
            // usuario sin privilegios y algunos puntos de montaje le estan
            // vetados. Se informa en lugar de ofrecer una ruta que fallara.
            let readable = fs::read_dir(&path)
                .map(|mut entries| entries.next().is_some())
                .unwrap_or(false);
            let owner_uid = metadata.uid();
            let reason = if readable {
                String::new()
            } else if owner_uid == 0 {
                "Solo root puede leer este punto de montaje".to_string()
            } else {
                format!("Pertenece al usuario con UID {}", owner_uid)
            };
            mounts.push(json!({
                "mount": mount,
                "label": path.file_name().unwrap_or_default().to_string_lossy(),
                "is_dir": true,
                "readable": readable,
                "owner_uid": owner_uid,
                "reason": reason,
            }));
        }
    }
    Ok(json!({"disks": mounts}))
}
