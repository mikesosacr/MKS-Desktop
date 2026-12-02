use serde_json::{json, Value};
use std::io::{Read, Write};
use std::os::unix::net::UnixStream;
use std::time::Duration;

const PRIVILEGED_SOCKET: &str = "/run/mks-privileged.sock";

fn fail(message: impl Into<String>, code: u16) -> (String, u16) {
    (message.into(), code)
}

fn ask_privileged(request: &Value) -> Result<Value, (String, u16)> {
    let mut stream = UnixStream::connect(PRIVILEGED_SOCKET)
        .map_err(|_| fail("El servicio de administración no está disponible.", 503))?;
    stream
        .set_read_timeout(Some(Duration::from_secs(20)))
        .map_err(|_| fail("No se pudo configurar la consulta.", 500))?;
    stream
        .set_write_timeout(Some(Duration::from_secs(20)))
        .map_err(|_| fail("No se pudo configurar la consulta.", 500))?;
    stream
        .write_all((request.to_string() + "\n").as_bytes())
        .map_err(|_| fail("No se pudo enviar la operación.", 500))?;
    let mut response = String::new();
    stream
        .read_to_string(&mut response)
        .map_err(|_| fail("No se pudo leer la respuesta.", 500))?;
    serde_json::from_str::<Value>(response.trim()).map_err(|_| fail("Respuesta no válida del servicio.", 500))
}

/// Lista las cuentas reales del sistema (solo lectura).
pub fn list_users() -> Result<Value, (String, u16)> {
    let data = ask_privileged(&json!({"action": "list_users"}))?;
    if data.get("ok").and_then(Value::as_bool) != Some(true) {
        let error = data.get("error").and_then(Value::as_str).unwrap_or("No se pudo obtener la lista de usuarios.");
        return Err(fail(error.to_string(), 400));
    }
    Ok(data)
}

/// Crea una cuenta real del sistema con contraseña y grupo según corresponda.
pub fn create_user(data: &Value) -> Result<Value, (String, u16)> {
    let name = data.get("name").and_then(Value::as_str).unwrap_or("");
    let password = data.get("password").and_then(Value::as_str).unwrap_or("");
    let admin = data.get("admin").and_then(Value::as_bool).unwrap_or(false);
    let request = json!({"action": "create_user", "name": name, "password": password, "admin": admin});
    let response = ask_privileged(&request)?;
    if response.get("ok").and_then(Value::as_bool) != Some(true) {
        let error = response.get("error").and_then(Value::as_str).unwrap_or("No se pudo crear el usuario.");
        return Err(fail(error.to_string(), 400));
    }
    Ok(response)
}

/// Concede o retira el grupo administrador a una cuenta existente.
pub fn set_admin(data: &Value) -> Result<Value, (String, u16)> {
    let name = data.get("name").and_then(Value::as_str).unwrap_or("");
    let admin = data.get("admin").and_then(Value::as_bool).unwrap_or(false);
    let request = json!({"action": "set_admin", "name": name, "admin": admin});
    let response = ask_privileged(&request)?;
    if response.get("ok").and_then(Value::as_bool) != Some(true) {
        let error = response.get("error").and_then(Value::as_str).unwrap_or("No se pudo modificar la cuenta.");
        return Err(fail(error.to_string(), 400));
    }
    Ok(response)
}

/// Elimina una cuenta del sistema y su carpeta personal.
pub fn delete_user(data: &Value) -> Result<Value, (String, u16)> {
    let name = data.get("name").and_then(Value::as_str).unwrap_or("");
    let request = json!({"action": "delete_user", "name": name});
    let response = ask_privileged(&request)?;
    if response.get("ok").and_then(Value::as_bool) != Some(true) {
        let error = response.get("error").and_then(Value::as_str).unwrap_or("No se pudo eliminar la cuenta.");
        return Err(fail(error.to_string(), 400));
    }
    Ok(response)
}