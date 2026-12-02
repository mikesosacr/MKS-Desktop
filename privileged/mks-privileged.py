#!/usr/bin/env python3
"""MKS privileged helper — operaciones administrativas fijas y mínimas.

Expone un conjunto cerrado de acciones (crear, eliminar, dar o quitar sudo)
sobre un socket Unix con permisos root:ubuntu. No ejecuta comandos arbitrarios:
cada acción usa una plantilla fija con argv validado, sin shell.
"""
import json
import os
import pwd
import re
import socket
import subprocess
import sys
import threading

SOCKET_PATH = "/run/mks-privileged.sock"
USER_RE = re.compile(r"^[a-z][a-z0-9_-]{2,31}$")
MIN_PASSWORD = 12
PROTECTED_USERS = {"root", "ubuntu", "daemon", "bin", "sys", "sync", "games", "man", "lp", "mail", "news", "uucp", "proxy", "www-data", "backup", "list", "irc", "gnats", "nobody"}
LOG_PATH = "/var/log/mks-privileged.log"
LOCK = threading.Lock()


def log(event):
    try:
        with open(LOG_PATH, "a", encoding="utf-8") as handle:
            handle.write(json.dumps(event, ensure_ascii=False) + "\n")
    except OSError:
        pass


def run(command):
    result = subprocess.run(
        command,
        input=None,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        shell=False,
        text=True,
        timeout=20,
        check=False,
    )
    return result.returncode, (result.stdout or "").strip(), (result.stderr or "").strip()


def user_exists(name):
    try:
        pwd.getpwnam(name)
        return True
    except KeyError:
        return False


def op_create_user(name, password, admin):
    if not USER_RE.fullmatch(name or ""):
        return {"ok": False, "error": "Nombre de usuario no válido. Usa 3-32 caracteres: minúsculas, números, guion o guion bajo, empezando por letra."}
    if user_exists(name):
        return {"ok": False, "error": "El usuario ya existe."}
    if name in PROTECTED_USERS:
        return {"ok": False, "error": "Ese nombre de usuario está reservado por el sistema."}
    if not isinstance(password, str) or len(password) < MIN_PASSWORD:
        return {"ok": False, "error": "La contraseña debe tener al menos %d caracteres." % MIN_PASSWORD}

    code, _, err = run(["useradd", "--create-home", "--shell", "/bin/bash", name])
    if code != 0:
        return {"ok": False, "error": "No se pudo crear el usuario: " + (err or "error desconocido")}

    change = subprocess.run(
        ["chpasswd"],
        input=name + ":" + password,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        shell=False,
        text=True,
        timeout=20,
        check=False,
    )
    if change.returncode != 0:
        run(["userdel", name])
        return {"ok": False, "error": "No se pudo establecer la contraseña; el usuario no fue creado."}

    if admin:
        run(["usermod", "-aG", "sudo", name])
    log({"action": "create_user", "user": name, "admin": bool(admin), "result": "ok"})
    return {"ok": True, "user": name, "admin": bool(admin)}


def op_delete_user(name):
    if name in PROTECTED_USERS or not user_exists(name):
        return {"ok": False, "error": "Ese usuario no puede eliminarse desde aquí."}
    code, _, err = run(["userdel", "-r", name])
    if code != 0:
        return {"ok": False, "error": "No se pudo eliminar el usuario: " + (err or "error desconocido")}
    log({"action": "delete_user", "user": name, "result": "ok"})
    return {"ok": True, "user": name}


def op_set_admin(name, admin):
    if name in PROTECTED_USERS or not user_exists(name):
        return {"ok": False, "error": "Ese usuario no puede modificarse desde aquí."}
    if admin:
        code, _, err = run(["usermod", "-aG", "sudo", name])
    else:
        code, _, err = run(["gpasswd", "-d", name, "sudo"])
    if code != 0:
        return {"ok": False, "error": "No se pudo cambiar el grupo administrador: " + (err or "error desconocido")}
    log({"action": "set_admin", "user": name, "admin": bool(admin), "result": "ok"})
    return {"ok": True, "user": name, "admin": bool(admin)}


def op_list_users():
    users = []
    for entry in pwd.getpwall():
        if entry.pw_uid < 1000 or entry.pw_uid > 60000:
            continue
        if entry.pw_name == "nobody":
            continue
        groups = subprocess.run(
            ["id", "-nG", entry.pw_name],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, shell=False, check=False
        ).stdout.split()
        users.append({
            "name": entry.pw_name,
            "uid": entry.pw_uid,
            "home": entry.pw_dir,
            "shell": entry.pw_shell,
            "admin": "sudo" in groups,
        })
    users.sort(key=lambda item: item["uid"])
    return {"ok": True, "users": users}


ACTIONS = {"create_user", "delete_user", "set_admin", "list_users", "list_authorized_users", "set_avatar"}

# Avatares disponibles: iconos propios de MKS. Nunca se acepta una ruta.
# El servicio tiene ProtectSystem=strict: solo /home, /etc, /var/log y /run
# son escribibles, asi que los avatares viven en el home del servicio.
AVATAR_DIR = "/home/ubuntu/.mks-avatars"
AVATAR_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,40}(?:/[A-Za-z0-9][A-Za-z0-9._-]{0,60}\.svg)?$")
DEFAULT_AVATAR = "system/user.svg"
# Grupo que root usa para autorizar cuentas administrativas del servidor.
AUTHORIZED_GROUP = "sudo"


def authorized_user(name):
    """True si root autorizó la cuenta: pertenece al grupo administrativo."""
    if not name or not USER_RE.fullmatch(name):
        return False
    if name == "root":
        return True
    try:
        import grp
        members = grp.getgrnam(AUTHORIZED_GROUP).gr_mem
    except (KeyError, OSError, ImportError):
        members = []
    if name in members:
        return True
    code, groups, _ = run(["id", "-nG", name])
    return code == 0 and AUTHORIZED_GROUP in groups.split()


def avatar_for(name):
    """Icono de avatar configurado para la cuenta (valor por defecto si no hay)."""
    path = os.path.join(AVATAR_DIR, name + ".json")
    try:
        with open(path, "r", encoding="utf-8") as handle:
            value = json.load(handle)
        icon = str(value.get("icon", ""))
        if AVATAR_RE.fullmatch(icon):
            return icon
    except (OSError, ValueError, AttributeError):
        pass
    return DEFAULT_AVATAR


def op_list_authorized_users():
    """Cuentas autorizadas por root: miembros del grupo administrativo y root."""
    users = []
    for entry in pwd.getpwall():
        if entry.pw_name == "root":
            users.append({
                "name": entry.pw_name,
                "uid": entry.pw_uid,
                "home": entry.pw_dir,
                "shell": entry.pw_shell,
                "avatar": avatar_for(entry.pw_name),
                "root": True,
            })
            continue
        if entry.pw_uid < 1000 or entry.pw_uid > 60000:
            continue
        if not authorized_user(entry.pw_name):
            continue
        users.append({
            "name": entry.pw_name,
            "uid": entry.pw_uid,
            "home": entry.pw_dir,
            "shell": entry.pw_shell,
            "avatar": avatar_for(entry.pw_name),
            "root": False,
        })
    users.sort(key=lambda item: (not item["root"], item["uid"]))
    return {"ok": True, "users": users}


def op_set_avatar(name, icon):
    if not authorized_user(name):
        return {"ok": False, "error": "Esa cuenta no está autorizada por root."}
    if not isinstance(icon, str) or not AVATAR_RE.fullmatch(icon):
        return {"ok": False, "error": "Avatar no válido."}
    try:
        os.makedirs(AVATAR_DIR, mode=0o755, exist_ok=True)
        path = os.path.join(AVATAR_DIR, name + ".json")
        temporary = path + ".tmp"
        with open(temporary, "w", encoding="utf-8") as handle:
            json.dump({"icon": icon}, handle)
        os.chmod(temporary, 0o644)
        os.replace(temporary, path)
    except OSError:
        return {"ok": False, "error": "No se pudo guardar el avatar."}
    log({"action": "set_avatar", "user": name, "icon": icon, "result": "ok"})
    return {"ok": True, "user": name, "avatar": icon}


def handle(connection):
    try:
        connection.settimeout(15)
        raw = connection.makefile("rb").readline(1 << 20)
        if not raw:
            return
        request = json.loads(raw.decode("utf-8"))
        if not isinstance(request, dict):
            raise ValueError("Petición no válida")
        action = request.get("action")
        if action == "list_users":
            response = op_list_users()
        elif action == "list_authorized_users":
            response = op_list_authorized_users()
        elif action == "set_avatar":
            response = op_set_avatar(request.get("name"), request.get("icon"))
        elif action == "create_user":
            response = op_create_user(request.get("name"), request.get("password"), bool(request.get("admin")))
        elif action == "set_admin":
            response = op_set_admin(request.get("name"), bool(request.get("admin")))
        elif action == "delete_user":
            response = op_delete_user(request.get("name"))
        else:
            response = {"ok": False, "error": "Acción no permitida."}
        connection.sendall((json.dumps(response, ensure_ascii=False) + "\n").encode("utf-8"))
    except Exception as error:  # el cliente nunca recibe detalles internos
        try:
            connection.sendall((json.dumps({"ok": False, "error": "Operación rechazada."}, ensure_ascii=False) + "\n").encode("utf-8"))
        except OSError:
            pass
        log({"action": "error", "detail": type(error).__name__})
    finally:
        try:
            connection.close()
        except OSError:
            pass


def main():
    if os.geteuid() != 0:
        print("Este servicio debe ejecutarse como root.", file=sys.stderr)
        return 1
    try:
        os.unlink(SOCKET_PATH)
    except FileNotFoundError:
        pass
    server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    server.bind(SOCKET_PATH)
    os.chmod(SOCKET_PATH, 0o660)
    try:
        import grp
        os.chown(SOCKET_PATH, 0, grp.getgrnam("ubuntu").gr_gid)
    except (KeyError, OSError, ImportError):
        pass
    server.listen(8)
    log({"action": "start"})
    while True:
        try:
            connection, _ = server.accept()
        except OSError:
            continue
        with LOCK:
            handle(connection)


if __name__ == "__main__":
    raise SystemExit(main())