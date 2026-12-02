use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

/// Información real del sistema Ubuntu, leída de /proc y de comandos de solo lectura.
pub type ApiResult<T> = Result<T, (String, u16)>;

fn fail(message: impl Into<String>, code: u16) -> (String, u16) {
    (message.into(), code)
}

fn read_trimmed(path: &str) -> Option<String> {
    fs::read_to_string(path)
        .ok()
        .map(|value| value.trim().to_string())
}

/// Directorios donde se buscan los iconos reales de los programas instalados.
/// Solo se admiten rutas del sistema, nunca rutas relativas ni del usuario.
const ICON_ROOTS: [&str; 5] = [
    "/usr/share/icons/hicolor",
    "/usr/share/icons/Adwaita",
    "/usr/share/icons/locolor",
    "/usr/share/icons/default",
    "/usr/share/pixmaps",
];

/// Tamaño máximo de un icono servido (512 KiB).
const ICON_MAX_BYTES: u64 = 512 * 1024;

/// Indice de iconos del sistema, construido una sola vez y reutilizado.
struct IconIndex {
    by_stem: HashMap<String, String>,
    by_file: HashMap<String, String>,
}

fn icon_score(path: &str) -> i32 {
    let mut score = 0;
    if path.contains("/apps/") {
        score += 100;
    }
    if path.contains("symbolic") {
        score -= 40;
    }
    for (position, size) in [
        "scalable", "512x512", "256x256", "192x192", "128x128", "96x96", "72x72", "64x64", "48x48", "36x36",
        "32x32", "24x24", "22x22", "16x16",
    ]
    .iter()
    .enumerate()
    {
        if path.contains(&format!("/{}/", size)) {
            score += 20 - position as i32;
            break;
        }
    }
    score
}

fn collect_icon_files(directory: &Path, depth: usize, index: &mut IconIndex) {
    if depth > 3 {
        return;
    }
    let entries = match fs::read_dir(directory) {
        Ok(entries) => entries,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let file_type = match entry.file_type() {
            Ok(value) => value,
            Err(_) => continue,
        };
        if file_type.is_dir() {
            collect_icon_files(&path, depth + 1, index);
            continue;
        }
        if !file_type.is_file() {
            continue;
        }
        let extension = match path.extension().and_then(|value| value.to_str()) {
            Some(value) => value.to_lowercase(),
            None => continue,
        };
        if !matches!(extension.as_str(), "svg" | "png" | "xpm") {
            continue;
        }
        let text = path.to_string_lossy().to_string();
        let stem = match path.file_stem().and_then(|value| value.to_str()) {
            Some(value) => value.to_lowercase(),
            None => continue,
        };
        let file = match path.file_name().and_then(|value| value.to_str()) {
            Some(value) => value.to_lowercase(),
            None => continue,
        };
        let score = icon_score(&text);
        let replace = match index.by_stem.get(&stem) {
            Some(existing) => score > icon_score(existing),
            None => true,
        };
        if replace {
            index.by_stem.insert(stem, text.clone());
        }
        let replace = match index.by_file.get(&file) {
            Some(existing) => score > icon_score(existing),
            None => true,
        };
        if replace {
            index.by_file.insert(file, text);
        }
    }
}

fn icon_index() -> &'static Mutex<IconIndex> {
    static INDEX: OnceLock<Mutex<IconIndex>> = OnceLock::new();
    INDEX.get_or_init(|| {
        let mut index = IconIndex {
            by_stem: HashMap::new(),
            by_file: HashMap::new(),
        };
        for root in ICON_ROOTS {
            collect_icon_files(Path::new(root), 0, &mut index);
        }
        Mutex::new(index)
    })
}

/// Resuelve el valor Icon= de una entrada .desktop al archivo real del icono.
fn resolve_icon(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return None;
    }
    let base = trimmed
        .rsplit('/')
        .next()
        .unwrap_or(trimmed)
        .to_lowercase();
    let index = icon_index().lock().ok()?;
    if let Some(found) = index.by_stem.get(&base) {
        return Some(found.clone());
    }
    if let Some(found) = index.by_stem.get(&format!("{}-symbolic", base)) {
        return Some(found.clone());
    }
    let short = base.split('.').next().unwrap_or(&base).to_string();
    if let Some(found) = index.by_stem.get(&short) {
        return Some(found.clone());
    }
    index.by_stem.get(&format!("{}-symbolic", short)).cloned()
}

/// Identificador opaco del icono: el nombre real del archivo dentro del indice.
fn icon_id(path: &str) -> String {
    Path::new(path)
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_lowercase()
}

/// Bytes del icono solicitado por identificador.
pub fn app_icon(id: &str) -> ApiResult<(Vec<u8>, &'static str)> {
    let clean = id.trim().to_lowercase();
    if clean.is_empty()
        || clean.len() > 128
        || !clean
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || character == '.' || character == '-' || character == '_')
    {
        return Err(("Icono no valido.".to_string(), 400));
    }
    let index = icon_index()
        .lock()
        .map_err(|_| ("Indice de iconos no disponible.".to_string(), 500))?;
    let path = index
        .by_file
        .get(&clean)
        .cloned()
        .ok_or_else(|| ("Icono no disponible.".to_string(), 404))?;
    let metadata = fs::metadata(&path).map_err(|_| ("Icono no disponible.".to_string(), 404))?;
    if metadata.len() > ICON_MAX_BYTES {
        return Err(("Icono demasiado grande.".to_string(), 413));
    }
    let mime = match Path::new(&path)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_lowercase()
        .as_str()
    {
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "xpm" => "image/x-xpixmap",
        _ => return Err(("Formato de icono no permitido.".to_string(), 415)),
    };
    let bytes = fs::read(&path).map_err(|_| ("Icono no disponible.".to_string(), 404))?;
    Ok((bytes, mime))
}

fn os_release() -> (String, String) {
    let mut pretty = String::new();
    let mut identifier = String::new();
    if let Ok(text) = fs::read_to_string("/etc/os-release") {
        for line in text.lines() {
            if let Some(value) = line.strip_prefix("PRETTY_NAME=") {
                pretty = value.trim_matches('"').to_string();
            }
            if let Some(value) = line.strip_prefix("ID=") {
                identifier = value.trim_matches('"').to_string();
            }
        }
    }
    (pretty, identifier)
}

fn cpu_model() -> String {
    if let Ok(text) = fs::read_to_string("/proc/cpuinfo") {
        for line in text.lines() {
            if let Some((key, value)) = line.split_once(':') {
                let key = key.trim().to_lowercase();
                if key == "model name" || key == "hardware" || key == "cpu model" {
                    let value = value.trim();
                    if !value.is_empty() {
                        return value.to_string();
                    }
                }
            }
        }
    }
    String::new()
}

fn cpu_count() -> usize {
    thread::available_parallelism()
        .map(|value| value.get())
        .unwrap_or(1)
}

/// Usuarios reales del sistema leídos de /etc/passwd (solo lectura).
/// Distingue cuentas de servicio, de usuario y root; no modifica nada.
pub fn users() -> ApiResult<Value> {
    let text = fs::read_to_string("/etc/passwd")
        .map_err(|error| fail(format!("No se pudo leer /etc/passwd: {}", error), 500))?;
    let mut items: Vec<Value> = Vec::new();
    for line in text.lines() {
        let fields: Vec<&str> = line.split(':').collect();
        if fields.len() < 7 {
            continue;
        }
        let uid: u32 = match fields[2].parse() {
            Ok(value) => value,
            Err(_) => continue,
        };
        let gid: u32 = fields[3].parse().unwrap_or(0);
        let kind = if uid == 0 {
            "administrador del sistema"
        } else if uid < 1000 {
            "cuenta de servicio"
        } else {
            "cuenta de usuario"
        };
        items.push(json!({
            "name": fields[0],
            "uid": uid,
            "gid": gid,
            "home": fields[5],
            "shell": fields[6],
            "kind": kind,
        }));
    }
    Ok(json!({"users": items, "count": items.len()}))
}

/// Aplicaciones reales de Ubuntu leídas de los archivos .desktop del sistema.
/// Devuelve nombre, comando, si requiere terminal y categorías.
pub fn apps() -> ApiResult<Value> {
    let mut items: Vec<Value> = Vec::new();
    let directories = ["/usr/share/applications", "/usr/local/share/applications"];
    for directory in directories {
        let entries = match fs::read_dir(directory) {
            Ok(entries) => entries,
            Err(_) => continue,
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|value| value.to_str()) != Some("desktop") {
                continue;
            }
            let text = match fs::read_to_string(&path) {
                Ok(value) => value,
                Err(_) => continue,
            };
            let mut name = String::new();
            let mut exec = String::new();
            let mut terminal = false;
            let mut categories = String::new();
            let mut icon = String::new();
            let mut in_desktop_entry = false;
            for line in text.lines() {
                if line.starts_with('[') {
                    in_desktop_entry = line.trim() == "[Desktop Entry]";
                    continue;
                }
                if !in_desktop_entry {
                    continue;
                }
                if let Some(value) = line.strip_prefix("Name=") {
                    if name.is_empty() {
                        name = value.trim().to_string();
                    }
                } else if let Some(value) = line.strip_prefix("Exec=") {
                    exec = value.trim().to_string();
                } else if let Some(value) = line.strip_prefix("Terminal=") {
                    terminal = value.trim().eq_ignore_ascii_case("true");
                } else if let Some(value) = line.strip_prefix("Categories=") {
                    categories = value.trim().to_string();
                } else if let Some(value) = line.strip_prefix("Icon=") {
                    if icon.is_empty() {
                        icon = value.trim().to_string();
                    }
                }
            }
            if name.is_empty() || exec.is_empty() {
                continue;
            }
            // Los códigos de campo %f/%U/%u se reservan para el archivo a abrir.
            exec = exec
                .replace("%f", "")
                .replace("%F", "")
                .replace("%u", "")
                .replace("%U", "")
                .replace("%i", "")
                .replace("%c", "")
                .replace("%k", "")
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ");
            // Icono real declarado por la entrada .desktop (nombre o ruta absoluta).
            let icon_path = resolve_icon(&icon);
            let icon_id = icon_path.as_deref().map(icon_id).unwrap_or_default();
            items.push(json!({
                "name": name,
                "exec": exec,
                "terminal": terminal || !exec.starts_with('/'),
                "categories": categories,
                "icon": icon_id,
                "icon_file": icon_path.unwrap_or_default(),
                "desktop_file": path.to_string_lossy(),
            }));
        }
    }
    items.sort_by(|a, b| {
        a["name"]
            .as_str()
            .unwrap_or("")
            .to_lowercase()
            .cmp(&b["name"].as_str().unwrap_or("").to_lowercase())
    });
    items.dedup_by(|a, b| a["name"] == b["name"]);
    Ok(json!({"apps": items, "count": items.len()}))
}

fn uptime_seconds() -> f64 {
    read_trimmed("/proc/uptime")
        .and_then(|value| value.split_whitespace().next().map(|item| item.to_string()))
        .and_then(|value| value.parse::<f64>().ok())
        .unwrap_or(0.0)
}

fn load_average() -> [f64; 3] {
    let mut result = [0.0; 3];
    if let Some(value) = read_trimmed("/proc/loadavg") {
        for (index, item) in value.split_whitespace().take(3).enumerate() {
            result[index] = item.parse::<f64>().unwrap_or(0.0);
        }
    }
    result
}

fn memory_info() -> Value {
    let mut total = 0_u64;
    let mut available = 0_u64;
    let mut cached = 0_u64;
    if let Ok(text) = fs::read_to_string("/proc/meminfo") {
        for line in text.lines() {
            let mut parts = line.split_whitespace();
            let key = parts.next().unwrap_or("");
            let value: u64 = parts.next().unwrap_or("0").parse().unwrap_or(0);
            match key {
                "MemTotal:" => total = value,
                "MemAvailable:" => available = value,
                "Cached:" => cached = value,
                _ => {}
            }
        }
    }
    let used = total.saturating_sub(available);
    json!({
        "total_kb": total,
        "available_kb": available,
        "used_kb": used,
        "cached_kb": cached,
        "use_percent": if total > 0 { (used * 100 / total) as u64 } else { 0 },
    })
}

fn cpu_times() -> Option<(u64, u64)> {
    let text = fs::read_to_string("/proc/stat").ok()?;
    let line = text.lines().next()?;
    let mut fields = line.split_whitespace().skip(1);
    let user: u64 = fields.next()?.parse().ok()?;
    let nice: u64 = fields.next()?.parse().ok()?;
    let system: u64 = fields.next()?.parse().ok()?;
    let idle: u64 = fields.next()?.parse().ok()?;
    let iowait: u64 = fields.next()?.parse().ok()?;
    let irq: u64 = fields.next()?.parse().ok()?;
    let softirq: u64 = fields.next()?.parse().ok()?;
    let steal: u64 = fields.next().unwrap_or("0").parse().unwrap_or(0);
    let busy = user + nice + system + irq + softirq + steal;
    let total = busy + idle + iowait;
    Some((busy, total))
}

/// Porcentaje de CPU del sistema medido sobre una ventana corta real.
pub fn cpu_usage() -> ApiResult<Value> {
    let first = match cpu_times() {
        Some(value) => value,
        None => return Err(fail("No se pudo leer /proc/stat", 500)),
    };
    thread::sleep(Duration::from_millis(220));
    let second = match cpu_times() {
        Some(value) => value,
        None => return Err(fail("No se pudo leer /proc/stat", 500)),
    };
    let busy_delta = second.0.saturating_sub(first.0);
    let total_delta = second.1.saturating_sub(first.1);
    let percent = if total_delta == 0 {
        0.0
    } else {
        (busy_delta as f64 * 100.0 / total_delta as f64).clamp(0.0, 100.0)
    };
    let load = load_average();
    Ok(json!({
        "usage_percent": (percent * 10.0).round() / 10.0,
        "cores": cpu_count(),
        "model": cpu_model(),
        "load_1m": load[0],
        "load_5m": load[1],
        "load_15m": load[2],
        "sampled_ms": 220,
    }))
}

/// Identidad del sistema: Ubuntu, kernel, arquitectura, CPU y uptime.
pub fn info() -> ApiResult<Value> {
    let (pretty, identifier) = os_release();
    let hostname = read_trimmed("/proc/sys/kernel/hostname").unwrap_or_default();
    let kernel = read_trimmed("/proc/sys/kernel/osrelease").unwrap_or_default();
    let uptime = uptime_seconds();
    let load = load_average();
    let days = (uptime / 86400.0).floor() as u64;
    let hours = ((uptime % 86400.0) / 3600.0).floor() as u64;
    let minutes = ((uptime % 3600.0) / 60.0).floor() as u64;
    Ok(json!({
        "hostname": hostname,
        "os": pretty,
        "os_id": identifier,
        "kernel": kernel,
        "architecture": std::env::consts::ARCH,
        "cpu_model": cpu_model(),
        "cpu_cores": cpu_count(),
        "uptime_seconds": uptime.round() as u64,
        "uptime_text": format!("{} d {} h {} min", days, hours, minutes),
        "load_average": [load[0], load[1], load[2]],
        "memory": memory_info(),
    }))
}

/// Interfaces de red con tráfico real leído de /proc/net/dev.
pub fn network() -> ApiResult<Value> {
    let text = fs::read_to_string("/proc/net/dev").unwrap_or_default();
    let mut interfaces = Vec::new();
    for line in text.lines().skip(2) {
        let (name, rest) = match line.split_once(':') {
            Some(parts) => parts,
            None => continue,
        };
        let name = name.trim().to_string();
        if name == "lo" {
            continue;
        }
        let fields: Vec<u64> = rest
            .split_whitespace()
            .filter_map(|item| item.parse::<u64>().ok())
            .collect();
        if fields.len() < 16 {
            continue;
        }
        let rx_bytes = fields[0];
        let tx_bytes = fields[8];
        interfaces.push(json!({
            "name": name,
            "rx_bytes": rx_bytes,
            "tx_bytes": tx_bytes,
            "rx_packets": fields[1],
            "tx_packets": fields[9],
            "up": rx_bytes + tx_bytes > 0,
        }));
    }

    // Direcciones IPv4 y puerta de enlace mediante `ip`, que solo consulta el sistema.
    let ip_output = Command::new("ip")
        .args(["-json", "addr", "show"])
        .output()
        .ok()
        .filter(|result| result.status.success())
        .map(|result| String::from_utf8_lossy(&result.stdout).into_owned());
    let mut addresses = Vec::new();
    if let Some(raw) = ip_output {
        if let Ok(parsed) = serde_json::from_str::<Value>(&raw) {
            if let Some(items) = parsed.as_array() {
                for item in items {
                    let name = item
                        .get("ifname")
                        .and_then(Value::as_str)
                        .unwrap_or_default()
                        .to_string();
                    if let Some(list) = item.get("addr_info").and_then(Value::as_array) {
                        for address in list {
                            if address.get("family").and_then(Value::as_str) == Some("inet") {
                                addresses.push(json!({
                                    "interface": name,
                                    "address": address.get("local").and_then(Value::as_str).unwrap_or_default(),
                                    "prefix": address.get("prefixlen").and_then(Value::as_u64).unwrap_or(0),
                                }));
                            }
                        }
                    }
                }
            }
        }
    }
    let default_gateway = Command::new("ip")
        .args(["route", "show", "default"])
        .output()
        .ok()
        .filter(|result| result.status.success())
        .map(|result| String::from_utf8_lossy(&result.stdout).into_owned())
        .and_then(|text| {
            let line = text.lines().next()?;
            let fields: Vec<&str> = line.split_whitespace().collect();
            let position = fields.iter().position(|token| *token == "via")?;
            fields.get(position + 1).map(|token| token.to_string())
        })
        .unwrap_or_default();

    Ok(json!({
        "interfaces": interfaces,
        "addresses": addresses,
        "default_gateway": default_gateway,
        "hostname": read_trimmed("/proc/sys/kernel/hostname").unwrap_or_default(),
    }))
}

/// Estado real del audio: dispositivos y volumen mediante `pactl`/`amixer` si existen.
pub fn audio() -> ApiResult<Value> {
    let pactl = Command::new("pactl").args(["info"]).output();
    let server = match pactl {
        Ok(result) if result.status.success() => {
            let text = String::from_utf8_lossy(&result.stdout);
            let name = text
                .lines()
                .find_map(|line| line.strip_prefix("Server Name:"))
                .map(|value| value.trim().to_string())
                .unwrap_or_default();
            Some(json!({"name": name}))
        }
        _ => None,
    };
    let sinks = Command::new("pactl")
        .args(["list", "short", "sinks"])
        .output()
        .ok()
        .filter(|result| result.status.success())
        .map(|result| {
            String::from_utf8_lossy(&result.stdout)
                .lines()
                .filter(|line| !line.trim().is_empty())
                .map(|line| {
                    let mut fields = line.split_whitespace();
                    json!({
                        "id": fields.next().unwrap_or_default(),
                        "name": fields.collect::<Vec<_>>().join(" "),
                    })
                })
                .collect::<Vec<Value>>()
        })
        .unwrap_or_default();
    let mixer = Command::new("amixer")
        .args(["get", "Master"])
        .output()
        .ok()
        .filter(|result| result.status.success())
        .map(|result| {
            let text = String::from_utf8_lossy(&result.stdout);
            let percent = text
                .split_whitespace()
                .find_map(|token| token.strip_prefix('[').and_then(|value| value.strip_suffix('%')))
                .and_then(|value| value.parse::<u64>().ok());
            json!({
                "master_percent": percent,
                "muted": text.contains("[off]"),
            })
        });
    let available = server.is_some() || !sinks.is_empty() || mixer.is_some();
    Ok(json!({
        "available": available,
        "server": server,
        "sinks": sinks,
        "mixer": mixer,
        "detail": if available {
            "Dispositivo de audio detectado en el servidor".to_string()
        } else {
            "Este servidor no expone un dispositivo de audio (Ubuntu Server en VPS)".to_string()
        },
    }))
}

/// Procesos del usuario actual ordenados por memoria resident.
pub fn processes(limit: usize) -> ApiResult<Value> {
    let mut rows: Vec<Value> = Vec::new();
    if let Ok(entries) = fs::read_dir("/proc") {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            let pid: u32 = match name.parse() {
                Ok(value) => value,
                Err(_) => continue,
            };
            let stat_path = format!("/proc/{}/stat", pid);
            let stat = match fs::read_to_string(&stat_path) {
                Ok(value) => value,
                Err(_) => continue,
            };
            let open = stat.find('(');
            let close = stat.rfind(')');
            let (command, rest) = match (open, close) {
                (Some(open), Some(close)) if close > open => (&stat[open + 1..close], &stat[close + 1..]),
                _ => continue,
            };
            let fields: Vec<&str> = rest.split_whitespace().collect();
            let rss_pages: u64 = fields.get(11).and_then(|value| value.parse().ok()).unwrap_or(0);
            let threads: u64 = fields.get(17).and_then(|value| value.parse().ok()).unwrap_or(0);
            let cmdline = fs::read(format!("/proc/{}/cmdline", pid))
                .ok()
                .map(|value| {
                    String::from_utf8_lossy(&value)
                        .replace('\0', " ")
                        .trim()
                        .to_string()
                })
                .unwrap_or_default();
            rows.push(json!({
                "pid": pid,
                "command": command,
                "cmdline": cmdline,
                "rss_kb": rss_pages * 4,
                "threads": threads,
            }));
        }
    }
    rows.sort_by(|a, b| {
        b["rss_kb"]
            .as_u64()
            .unwrap_or(0)
            .cmp(&a["rss_kb"].as_u64().unwrap_or(0))
    });
    rows.truncate(limit.max(1).min(50));
    Ok(json!({"processes": rows, "count": rows.len()}))
}

/// Volumen de datos de los puntos de montaje, leído con `df` (sin shell).
pub fn filesystems() -> ApiResult<Value> {
    let output = Command::new("df")
        .args(["-k", "--output=source,fstype,size,used,avail,pcent,target", "-x", "tmpfs", "-x", "devtmpfs", "-x", "squashfs"])
        .output()
        .map_err(|error| fail(format!("No se pudo consultar el almacenamiento: {}", error), 500))?;
    if !output.status.success() {
        return Err(fail("No se pudo consultar el almacenamiento", 500));
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let mut disks = Vec::new();
    for line in text.lines().skip(1) {
        let fields: Vec<&str> = line.split_whitespace().collect();
        if fields.len() < 7 {
            continue;
        }
        let size: u64 = fields[2].parse().unwrap_or(0);
        let used: u64 = fields[3].parse().unwrap_or(0);
        let available: u64 = fields[4].parse().unwrap_or(0);
        disks.push(json!({
            "source": fields[0],
            "fstype": fields[1],
            "total_kb": size,
            "used_kb": used,
            "available_kb": available,
            "use_percent": fields[5],
            "mount": fields[6],
        }));
    }
    Ok(json!({"disks": disks}))
}

/// Mide presión de CPU y memoria para el monitor de rendimiento.
pub fn performance() -> ApiResult<Value> {
    let cpu = cpu_usage()?;
    let memory = memory_info();
    Ok(json!({
        "cpu": cpu,
        "memory": memory,
        "load_average": load_average(),
        "uptime_seconds": uptime_seconds().round() as u64,
        "measured_at": Instant::now().elapsed().as_secs(),
    }))
}
