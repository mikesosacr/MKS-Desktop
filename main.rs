use serde_json::json;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use tiny_http::{Header, Response, Server, StatusCode};

const ROOT: &str = "/home/ubuntu/mks-files";

fn json_response(body: String, status: u16) -> Response<std::io::Cursor<Vec<u8>>> {
    let header = Header::from_bytes(
        "Content-Type",
        "application/json; charset=utf-8"
    ).unwrap();

    Response::from_string(body)
        .with_status_code(StatusCode(status))
        .with_header(header)
}

fn decode_component(input: &str) -> Option<String> {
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

fn requested_path(url: &str) -> Option<PathBuf> {
    let relative = match url.split_once('?').and_then(|(_, query)| {
        query.split('&').find_map(|part| {
            let (key, value) = part.split_once('=')?;
            if key == "path" { Some(value) } else { None }
        })
    }) {
        Some(value) => decode_component(value)?,
        None => String::new(),
    };

    let relative = relative.trim_matches('/');

    if relative.is_empty() {
        return Some(PathBuf::from(ROOT));
    }

    let mut components = Path::new(relative).components();

    let first = match components.next()? {
        Component::Normal(name) => name.to_str()?,
        _ => return None,
    };

    let allowed = [
        "Escritorio", "Documentos", "Descargas",
        "Imágenes", "Música", "Vídeos"
    ];

    if !allowed.contains(&first) {
        return None;
    }

    // Permite descendientes dentro de una biblioteca aprobada, pero nunca
    // traversal, rutas absolutas ni componentes especiales. canonicalize()
    // vuelve a comprobar después que el destino sigue dentro de ROOT.
    for component in components {
        match component {
            Component::Normal(_) => {}
            _ => return None,
        }
    }

    Some(Path::new(ROOT).join(relative))
}

fn list_files(url: &str) -> Response<std::io::Cursor<Vec<u8>>> {
    let root = match fs::canonicalize(ROOT) {
        Ok(path) => path,
        Err(_) => return json_response(
            json!({"error": "No se pudo acceder al espacio de archivos"}).to_string(),
            500
        ),
    };

    let requested = match requested_path(url) {
        Some(path) => path,
        None => return json_response(
            json!({"error": "Ruta no permitida"}).to_string(),
            400
        ),
    };

    let directory = match fs::canonicalize(&requested) {
        Ok(path) if path.starts_with(&root) && path.is_dir() => path,
        _ => return json_response(
            json!({"error": "Carpeta no disponible"}).to_string(),
            404
        ),
    };

    let entries = match fs::read_dir(&directory) {
        Ok(entries) => entries,
        Err(_) => return json_response(
            json!({"error": "No se pudo leer la carpeta"}).to_string(),
            403
        ),
    };

    let mut files = Vec::new();

    for entry in entries.flatten() {
        let path = entry.path();

        let safe_path = match fs::canonicalize(&path) {
            Ok(path) if path.starts_with(&root) => path,
            _ => continue,
        };

        let metadata = match fs::metadata(&safe_path) {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };

        let name = entry.file_name().to_string_lossy().into_owned();

        files.push(json!({
            "name": name,
            "is_dir": metadata.is_dir(),
            "size": if metadata.is_file() { metadata.len() } else { 0 }
        }));
    }

    files.sort_by(|a, b| {
        let a_dir = a["is_dir"].as_bool().unwrap_or(false);
        let b_dir = b["is_dir"].as_bool().unwrap_or(false);

        b_dir.cmp(&a_dir).then_with(|| {
            a["name"].as_str().unwrap_or("")
                .to_lowercase()
                .cmp(&b["name"].as_str().unwrap_or("").to_lowercase())
        })
    });

    json_response(
        json!({
            "path": directory.strip_prefix(&root)
                .unwrap_or(Path::new(""))
                .to_string_lossy(),
            "files": files
        }).to_string(),
        200
    )
}

fn disk_info() -> Response<std::io::Cursor<Vec<u8>>> {
    let output = Command::new("df").args(["-k", "/"]).output();

    match output {
        Ok(result) if result.status.success() => {
            let text = String::from_utf8_lossy(&result.stdout);
            let line = text.lines().last().unwrap_or("");
            let fields: Vec<&str> = line.split_whitespace().collect();

            if fields.len() < 6 {
                return json_response(
                    json!({"error": "No se pudo interpretar el almacenamiento"}).to_string(),
                    500
                );
            }

            json_response(json!({
                "total_kb": fields[1].parse::<u64>().unwrap_or(0),
                "used_kb": fields[2].parse::<u64>().unwrap_or(0),
                "available_kb": fields[3].parse::<u64>().unwrap_or(0),
                "use_percent": fields[4],
                "mount": fields[5],
            }).to_string(), 200)
        }
        _ => json_response(
            json!({"error": "No se pudo leer el almacenamiento"}).to_string(),
            500
        ),
    }
}

fn main() {
    let server = Server::http("127.0.0.1:8766")
        .expect("No se pudo iniciar MKS API");

    println!("MKS API escuchando en 127.0.0.1:8766");

    for request in server.incoming_requests() {
        let url = request.url().to_string();

        let response = match (request.method().as_str(), url.split('?').next().unwrap_or("")) {
            ("GET", "/api/health") => json_response(
                json!({"service": "mks-api", "status": "ok"}).to_string(),
                200
            ),
            ("GET", "/api/system/memory") => {
                match fs::read_to_string("/proc/meminfo") {
                    Ok(contents) => {
                        let mut total = 0_u64;
                        let mut available = 0_u64;

                        for line in contents.lines() {
                            if let Some(value) = line.strip_prefix("MemTotal:") {
                                total = value.split_whitespace()
                                    .next().unwrap_or("0").parse().unwrap_or(0);
                            }
                            if let Some(value) = line.strip_prefix("MemAvailable:") {
                                available = value.split_whitespace()
                                    .next().unwrap_or("0").parse().unwrap_or(0);
                            }
                        }

                        json_response(json!({
                            "total_kb": total,
                            "available_kb": available
                        }).to_string(), 200)
                    }
                    Err(_) => json_response(
                        json!({"error": "No se pudo leer la memoria"}).to_string(),
                        500
                    ),
                }
            }
            ("GET", "/api/files") => list_files(&url),
            ("GET", "/api/system/disk") => disk_info(),
            _ => json_response(
                json!({"error": "Ruta no disponible"}).to_string(),
                404
            ),
        };

        let _ = request.respond(response);
    }
}
