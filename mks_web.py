#!/usr/bin/python3
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from pathlib import Path
from urllib.parse import urlsplit, unquote, quote
from http.cookies import SimpleCookie
from collections import defaultdict, deque
import os, json, time, re, hmac, hashlib, secrets, threading, shlex, subprocess, socket, select, http.client, signal, pwd

WEB_ROOT = "/home/ubuntu/mks-desktop"
API_ROOT = "http://127.0.0.1:8766"
BROWSER_APP_HOST = "127.0.0.1"
BROWSER_APP_PORT = 6080
BROWSER_APP_PREFIX = "/apps/browser"
APP_ICON_PREFIX = "/icons/app/"
PUBLIC_ORIGIN = "https://129.153.217.162"
COOKIE = "mks_session"
IDLE_TIMEOUT = 1800
MAX_SESSION_AGE = 43200
LOGIN_WINDOW = 300
LOGIN_MAX_ATTEMPTS = 5
sessions = {}
attempts = defaultdict(deque)
launched_apps = {}
lock = threading.Lock()

# Directorios donde pueden estar las entradas .desktop lanzables.
DESKTOP_DIRS = ("/usr/share/applications", "/usr/local/share/applications")
# Directorios permitidos para el ejecutable de una aplicacion grafica.
APP_EXEC_PREFIXES = ("/usr/bin/", "/usr/local/bin/", "/opt/", "/usr/lib/")


def read_desktop_entry(desktop_file):
    """Lee una entrada .desktop del sistema y devuelve nombre, terminal y comando."""
    if not isinstance(desktop_file, str) or not desktop_file:
        return None
    if "/" in desktop_file or "\\" in desktop_file:
        return None
    name = desktop_file
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.desktop", name):
        return None
    for directory in DESKTOP_DIRS:
        candidate = Path(directory) / name
        try:
            resolved = candidate.resolve(strict=True)
        except (OSError, RuntimeError):
            continue
        if resolved.parent != Path(directory).resolve():
            continue
        if not resolved.is_file():
            continue
        try:
            text = resolved.read_text(encoding="utf-8", errors="replace")
        except OSError:
            return None
        title = ""
        command = ""
        terminal = False
        in_entry = False
        for line in text.splitlines():
            if line.startswith("["):
                in_entry = line.strip() == "[Desktop Entry]"
                continue
            if not in_entry:
                continue
            if line.startswith("Name=") and not title:
                title = line[5:].strip()
            elif line.startswith("Exec=") and not command:
                command = line[5:].strip()
            elif line.startswith("Terminal="):
                terminal = line[9:].strip().lower() == "true"
        if not command:
            return None
        for code in ("%f", "%F", "%u", "%U", "%i", "%c", "%k", "%d", "%D", "%n", "%N", "%v", "%m"):
            command = command.replace(code, "")
        try:
            argv = shlex.split(command)
        except ValueError:
            return None
        argv = [part for part in argv if part]
        if not argv:
            return None
        return {"name": title or name, "terminal": terminal, "argv": argv}
    return None

# Iconos reales de los programas instalados. La resolucion vive en la API Rust
# (unica fuente de verdad); el puente solo valida y reenvia los bytes.
APP_ICON_PREFIX = "/icons/app/"
APP_ICON_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,95}")
APP_ICON_MAX_BYTES = 512 * 1024

# Servicio privilegiado de administracion (se ejecuta como root).
PRIVILEGED_SOCKET = "/run/mks-privileged.sock"
SESSION_USER_KEY = "user"


def ask_privileged(request):
    """Consulta al servicio privilegiado por su socket Unix."""
    try:
        connection = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        connection.settimeout(10)
        connection.connect(PRIVILEGED_SOCKET)
        connection.sendall((json.dumps(request) + "\n").encode("utf-8"))
        chunks = []
        while True:
            data = connection.recv(65536)
            if not data:
                break
            chunks.append(data)
        connection.close()
        raw = b"".join(chunks).decode("utf-8", "replace").strip()
        return json.loads(raw) if raw else {"ok": False, "error": "Respuesta vacía del servicio."}
    except (OSError, ValueError):
        return {"ok": False, "error": "El servicio de administración no está disponible."}


def authorized_users():
    """Cuentas autorizadas por root (grupo administrativo) con su avatar."""
    response = ask_privileged({"action": "list_authorized_users"})
    if not response.get("ok"):
        return []
    users = []
    for item in response.get("users", []):
        if not isinstance(item, dict):
            continue
        name = str(item.get("name", ""))
        if not re.fullmatch(r"[a-z][a-z0-9_-]{0,31}", name) and name != "root":
            continue
        users.append({
            "name": name,
            "avatar": str(item.get("avatar", "security.svg")),
            "root": bool(item.get("root")),
        })
    return users


def read_credential():
    directory = os.environ.get("CREDENTIALS_DIRECTORY", "")
    if not directory:
        raise RuntimeError("systemd no proporcionó la credencial")
    value = (Path(directory) / "mks-login-hash").read_text().strip()
    if not re.fullmatch(r"[0-9a-f]{64}:[0-9a-f]{64}", value):
        raise RuntimeError("Formato de credencial no válido")
    salt, digest = value.split(":")
    return bytes.fromhex(salt), bytes.fromhex(digest)


SALT, DIGEST = read_credential()


def verify_password(password):
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), SALT, 600000)
    return hmac.compare_digest(candidate, DIGEST)


class MKSHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_ROOT, **kwargs)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if getattr(self, "_mks_icon_cache", False):
            self.send_header("Cache-Control", "private, max-age=86400")
        else:
            self.send_header("Cache-Control", "no-store")
        same_origin_frame = getattr(self, "_mks_same_origin_frame", False)
        self.send_header("X-Frame-Options", "SAMEORIGIN" if same_origin_frame else "DENY")
        self.send_header("Content-Security-Policy", "frame-ancestors 'self'" if same_origin_frame else "frame-ancestors 'none'")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        super().end_headers()
        self._mks_same_origin_frame = False
        self._mks_icon_cache = False

    def discard_body(self):
        """Lee y descarta el cuerpo de la peticion.

        En HTTP/1.1 con keep-alive, si una rama responde sin consumir el
        cuerpo, sus bytes se interpretan como la siguiente linea de peticion
        (por ejemplo, '{}GET / HTTP/1.1') y el servidor responde 501.
        """
        try:
            length = int(self.headers.get("Content-Length", "0") or 0)
        except (TypeError, ValueError):
            length = 0
        if length <= 0:
            return
        if self.headers.get("Transfer-Encoding"):
            self.close_connection = True
            return
        try:
            self.rfile.read(min(length, 65536))
        except OSError:
            self.close_connection = True

    def send_json(self, status, data, headers=()):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def origin_ok(self):
        origin = self.headers.get("Origin")
        return not origin or hmac.compare_digest(origin.rstrip("/"), PUBLIC_ORIGIN)

    def token(self):
        try:
            cookie = SimpleCookie()
            cookie.load(self.headers.get("Cookie", ""))
            item = cookie.get(COOKIE)
            return item.value if item else ""
        except Exception:
            return ""

    def authenticated(self):
        token = self.token()
        if not token:
            return False
        now = time.time()
        with lock:
            item = sessions.get(token)
            if not item:
                return False
            if now - item["last"] > IDLE_TIMEOUT or now - item["created"] > MAX_SESSION_AGE:
                sessions.pop(token, None)
                return False
            item["last"] = now
            return True

    def login_allowed(self):
        now = time.time()
        with lock:
            bucket = attempts[self.client_address[0]]
            while bucket and now - bucket[0] > LOGIN_WINDOW:
                bucket.popleft()
            if len(bucket) >= LOGIN_MAX_ATTEMPTS:
                return False
            bucket.append(now)
            return True

    def do_POST(self):
        path = urlsplit(self.path).path

        if path in ("/apps/launch", "/apps/stop"):
            self.handle_app_action(path)
            return

        if path == "/terminal/execute":
            origin = self.headers.get("Origin", "")
            if not origin or not hmac.compare_digest(origin.rstrip("/"), PUBLIC_ORIGIN):
                self.send_json(403, {"error": "Origen no permitido"})
                return
            if not self.authenticated():
                self.send_json(401, {"error": "Sesión no autenticada"})
                return
            if self.headers.get("Transfer-Encoding"):
                self.send_json(400, {"error": "Transferencia no permitida"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length < 2 or length > 1024:
                    self.send_json(400, {"error": "Tamaño de solicitud no válido"})
                    return
                data = json.loads(self.rfile.read(length).decode("utf-8"))
                if not isinstance(data, dict):
                    raise ValueError("JSON no válido")
                command = data.get("command", "")
                if not isinstance(command, str) or len(command) > 200:
                    raise ValueError("Comando no válido")
                argv = tuple(shlex.split(command, posix=True))
            except (ValueError, UnicodeDecodeError, OSError):
                self.send_json(400, {"error": "Solicitud no válida"})
                return

            allowed = {
                ("pwd",): ("pwd",),
                ("whoami",): ("whoami",),
                ("date",): ("date",),
                ("uptime",): ("uptime",),
                ("free", "-h"): ("free", "-h"),
                ("df", "-h"): ("df", "-h"),
                ("uname", "-a"): ("uname", "-a"),
                ("ls",): ("ls",),
            }
            if argv == ("help",):
                self.send_json(200, {
                    "ok": True,
                    "output": "Comandos disponibles:\\n"
                              "help       Mostrar esta ayuda\\n"
                              "pwd        Directorio de trabajo\\n"
                              "ls         Listar MKS Desktop\\n"
                              "whoami     Usuario del proceso\\n"
                              "date       Fecha y hora del servidor\\n"
                              "uptime     Tiempo encendido\\n"
                              "free -h    Memoria del sistema\\n"
                              "df -h      Espacio en disco\\n"
                              "uname -a   Información del sistema\\n"
                              "clear      Limpiar la pantalla"
                })
                return
            if not argv or argv not in allowed:
                self.send_json(400, {
                    "ok": False,
                    "error": "Comando no permitido. Escribe help para ver la lista."
                })
                return

            try:
                result = subprocess.run(
                    allowed[argv],
                    cwd=WEB_ROOT,
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    timeout=3,
                    check=False,
                    shell=False,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}
                )
                output = (result.stdout or "")[:12000]
                self.send_json(200, {
                    "ok": result.returncode == 0,
                    "output": output or "(sin salida)",
                    "returncode": result.returncode
                })
            except subprocess.TimeoutExpired:
                self.send_json(200, {
                    "ok": False,
                    "error": "El comando superó el límite de 3 segundos."
                })
            except OSError:
                self.send_json(500, {
                    "ok": False,
                    "error": "No se pudo ejecutar la consulta."
                })
            return

        # Las operaciones de archivos solo se admiten desde la interfaz autorizada.
        api_post_routes = (
            "/api/files/action", "/api/trash/restore", "/api/trash/delete",
            "/api/fs/action", "/api/fs/trash/restore", "/api/fs/trash/delete",
            "/api/admin/users", "/api/admin/users/admin", "/api/admin/users/delete",
        )
        if path in api_post_routes:
            origin = self.headers.get("Origin", "")
            if not origin or not hmac.compare_digest(origin.rstrip("/"), PUBLIC_ORIGIN):
                self.send_json(403, {"error": "Origen no permitido"})
                return
            if not self.authenticated():
                self.send_json(401, {"error": "Sesión no autenticada"})
                return
            if self.headers.get("Transfer-Encoding"):
                self.send_json(400, {"error": "Transferencia no permitida"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length < 2 or length > 65536:
                    self.send_json(400, {"error": "Tamaño de solicitud no válido"})
                    return
                body = self.rfile.read(length)
                data = json.loads(body.decode("utf-8"))
                if not isinstance(data, dict):
                    self.send_json(400, {"error": "JSON no válido"})
                    return
            except (ValueError, UnicodeDecodeError, OSError):
                self.send_json(400, {"error": "Solicitud no válida"})
                return

            try:
                request = Request(
                    API_ROOT + path,
                    data=body,
                    headers={
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                    },
                    method="POST",
                )
                with urlopen(request, timeout=10) as response:
                    result_body = response.read(65536)
                    status = response.status
                    content_type = response.headers.get(
                        "Content-Type", "application/json; charset=utf-8"
                    )
            except HTTPError as error:
                result_body = error.read(65536)
                status = error.code
                content_type = error.headers.get(
                    "Content-Type", "application/json; charset=utf-8"
                )
            except (URLError, TimeoutError, OSError):
                self.send_json(502, {"error": "API MKS no disponible"})
                return

            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(result_body)))
            self.end_headers()
            self.wfile.write(result_body)
            return

        if path not in ("/auth/login", "/auth/logout", "/auth/users", "/auth/avatar"):
            self.discard_body()
            self.send_json(404, {"error": "Ruta no disponible"})
            return
        if not self.origin_ok():
            self.discard_body()
            self.send_json(403, {"error": "Origen no permitido"})
            return

        if path == "/auth/logout":
            self.discard_body()
            token = self.token()
            with lock:
                sessions.pop(token, None)
            cookie = (("Set-Cookie", f"{COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict"),)
            self.send_json(200, {"ok": True, "authenticated": False}, cookie)
            return

        if path == "/auth/avatar":
            origin = self.headers.get("Origin", "")
            if not origin or not hmac.compare_digest(origin.rstrip("/"), PUBLIC_ORIGIN):
                self.send_json(403, {"error": "Origen no permitido"})
                return
            if not self.authenticated():
                self.send_json(401, {"error": "Sesión no autenticada"})
                return
            if self.headers.get("Transfer-Encoding"):
                self.send_json(400, {"error": "Transferencia no permitida"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length < 2 or length > 2048:
                    raise ValueError("Tamaño de solicitud no válido")
                data = json.loads(self.rfile.read(length).decode("utf-8"))
                if not isinstance(data, dict):
                    raise ValueError("JSON no válido")
            except (ValueError, UnicodeDecodeError, OSError):
                self.send_json(400, {"error": "Solicitud no válida"})
                return
            name = str(data.get("name", ""))
            icon = str(data.get("icon", ""))
            response = ask_privileged({"action": "set_avatar", "name": name, "icon": icon})
            if not response.get("ok"):
                self.send_json(400, {"error": response.get("error", "No se pudo guardar el avatar.")})
                return
            self.send_json(200, {"ok": True, "name": name, "avatar": response.get("avatar", icon)})
            return

        if not self.login_allowed():
            self.send_json(429, {"error": "Demasiados intentos. Espera unos minutos."},
                           (("Retry-After", "300"),))
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 2 or length > 4096:
                self.send_json(400, {"error": "Solicitud no válida"})
                return
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            password = data.get("password", "") if isinstance(data, dict) else ""
            if not isinstance(password, str) or len(password) > 1024:
                password = ""
            requested_user = data.get("user", "") if isinstance(data, dict) else ""
            if not isinstance(requested_user, str) or len(requested_user) > 64:
                requested_user = ""
        except (ValueError, UnicodeDecodeError):
            self.send_json(400, {"error": "Solicitud no válida"})
            return

        if not verify_password(password):
            self.send_json(401, {"error": "Contraseña incorrecta"})
            return

        # El usuario elegido debe estar autorizado por root.
        session_user = os.environ.get("MKS_SERVICE_USER", "ubuntu")
        avatar = "security.svg"
        if requested_user:
            match = next((item for item in authorized_users() if item["name"] == requested_user), None)
            if not match:
                self.send_json(403, {"error": "Esa cuenta no está autorizada por root."})
                return
            session_user = match["name"]
            avatar = match["avatar"]

        token = secrets.token_urlsafe(32)
        now = time.time()
        with lock:
            sessions[token] = {"created": now, "last": now, SESSION_USER_KEY: session_user, "avatar": avatar}
            attempts.pop(self.client_address[0], None)
        cookie = (("Set-Cookie",
                   f"{COOKIE}={token}; Path=/; Max-Age={MAX_SESSION_AGE}; HttpOnly; Secure; SameSite=Strict"),)
        self.send_json(200, {"ok": True, "authenticated": True, "user": session_user, "avatar": avatar}, cookie)

    def handle_app_action(self, path):
        """Ejecuta o cierra aplicaciones graficas del servidor en la sesion :99."""
        origin = self.headers.get("Origin", "")
        if not origin or not hmac.compare_digest(origin.rstrip("/"), PUBLIC_ORIGIN):
            self.send_json(403, {"error": "Origen no permitido"})
            return
        if not self.authenticated():
            self.send_json(401, {"error": "Sesión no autenticada"})
            return
        if self.headers.get("Transfer-Encoding"):
            self.send_json(400, {"error": "Transferencia no permitida"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 2 or length > 2048:
                raise ValueError("Tamaño de solicitud no válido")
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("JSON no válido")
        except (ValueError, UnicodeDecodeError, OSError):
            self.send_json(400, {"error": "Solicitud no válida"})
            return

        if path == "/apps/stop":
            pid = data.get("pid")
            if not isinstance(pid, int) or pid <= 0:
                self.send_json(400, {"error": "Identificador no válido"})
                return
            with lock:
                tracked = launched_apps.get(pid)
            if not tracked:
                self.send_json(404, {"error": "La aplicación no está en ejecución"})
                return
            child = tracked.get("process")
            try:
                os.killpg(os.getpgid(pid), signal.SIGTERM)
            except (OSError, ProcessLookupError):
                pass
            if child is not None:
                try:
                    child.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    try:
                        os.killpg(os.getpgid(pid), signal.SIGKILL)
                    except (OSError, ProcessLookupError):
                        pass
                    try:
                        child.wait(timeout=2)
                    except subprocess.TimeoutExpired:
                        pass
            with lock:
                launched_apps.pop(pid, None)
            self.send_json(200, {"ok": True, "stopped": pid})
            return

        desktop_file = data.get("desktop_file", "")
        if not isinstance(desktop_file, str) or len(desktop_file) > 200:
            self.send_json(400, {"error": "Aplicación no válida"})
            return
        entry = read_desktop_entry(desktop_file)
        if not entry:
            self.send_json(404, {"error": "La aplicación no está disponible en el servidor"})
            return
        if entry["terminal"]:
            self.send_json(400, {"error": "Esta aplicación es de consola: se ejecuta en la Terminal"})
            return
        argv = entry["argv"]
        if not argv:
            self.send_json(400, {"error": "La aplicación no declara un comando válido"})
            return
        executable = argv[0]
        if not executable.startswith("/") or not any(
                executable.startswith(prefix) for prefix in ("/usr/bin/", "/usr/local/bin/", "/opt/", "/usr/lib/")):
            self.send_json(400, {"error": "El comando de la aplicación no está permitido"})
            return
        if not Path(executable).is_file():
            self.send_json(404, {"error": "El programa de la aplicación no está instalado"})
            return
        environment = {
            "DISPLAY": ":99",
            "HOME": "/home/ubuntu",
            "PATH": "/usr/local/bin:/usr/bin:/bin",
            "XAUTHORITY": "/home/ubuntu/.mks-browser/Xauthority",
            "LANG": "C.UTF-8",
            "LC_ALL": "C.UTF-8",
            "XDG_RUNTIME_DIR": "/home/ubuntu/.mks-browser/run",
        }
        try:
            Path(environment["XDG_RUNTIME_DIR"]).mkdir(parents=True, exist_ok=True)
        except OSError:
            environment.pop("XDG_RUNTIME_DIR", None)
        try:
            log = open("/home/ubuntu/.mks-browser/logs/gui-apps.log", "ab", buffering=0)
            process = subprocess.Popen(
                argv,
                env=environment,
                stdin=subprocess.DEVNULL,
                stdout=log,
                stderr=subprocess.STDOUT,
                start_new_session=True,
                close_fds=True,
                cwd="/home/ubuntu",
            )
        except (OSError, ValueError):
            self.send_json(502, {"error": "No se pudo iniciar la aplicación"})
            return
        with lock:
            # Recoger aplicaciones terminadas para no dejar procesos zombis.
            for old_pid in [pid for pid, item in launched_apps.items() if item.get("process") and item["process"].poll() is not None]:
                launched_apps.pop(old_pid, None)
            launched_apps[process.pid] = {
                "name": entry["name"],
                "desktop_file": desktop_file,
                "process": process,
            }
        self.send_json(200, {"ok": True, "pid": process.pid, "name": entry["name"]})

    def send_app_icon(self, name):
        """Reenvia a la API el icono real de un programa instalado."""
        if not self.authenticated():
            return self.send_json(401, {"error": "Sesión no autenticada"})
        identifier = unquote(name)
        if not APP_ICON_NAME.fullmatch(identifier):
            return self.send_json(400, {"error": "Icono no válido"})
        try:
            upstream = http.client.HTTPConnection("127.0.0.1", 8766, timeout=15)
            upstream.request("GET", "/api/system/app-icon/" + quote(identifier, safe=""))
            response = upstream.getresponse()
            body = response.read(APP_ICON_MAX_BYTES + 1)
            status = response.status
            content_type = response.headers.get("Content-Type", "application/octet-stream")
            upstream.close()
        except (OSError, ValueError, http.client.HTTPException):
            return self.send_json(502, {"error": "No se pudo consultar el icono"})
        if status != 200:
            return self.send_json(status if status in (400, 404, 413, 415) else 502,
                                  {"error": "Icono no disponible"})
        if len(body) > APP_ICON_MAX_BYTES:
            return self.send_json(413, {"error": "Icono demasiado grande"})
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self._mks_icon_cache = True
        self.end_headers()
        self.wfile.write(body)
        return True

    def browser_app_request(self):
        """Reenvia una peticion HTTP al appliance noVNC (loopback)."""
        origin = self.headers.get("Origin", "").rstrip("/")
        if origin and not hmac.compare_digest(origin, PUBLIC_ORIGIN):
            return self.send_json(403, {"error": "Origen no permitido"})
        if not self.authenticated():
            return self.send_json(401, {"error": "Sesion no autenticada"})
        target = self.path[len(BROWSER_APP_PREFIX):] or "/"
        if not target.startswith("/"):
            return self.send_json(404, {"error": "Ruta no disponible"})
        forwarded = {}
        for header, value in self.headers.items():
            if header.lower() in ("host", "connection", "origin", "referer", "content-length", "keep-alive"):
                continue
            forwarded[header] = value
        forwarded["Host"] = "%s:%d" % (BROWSER_APP_HOST, BROWSER_APP_PORT)
        forwarded["Origin"] = PUBLIC_ORIGIN
        forwarded["Connection"] = "close"
        try:
            upstream = http.client.HTTPConnection(BROWSER_APP_HOST, BROWSER_APP_PORT, timeout=30)
            upstream.request("GET", target, headers=forwarded)
            response = upstream.getresponse()
            body = response.read()
            status = response.status
            upstream_headers = response.getheaders()
            upstream.close()
        except (OSError, ValueError, http.client.HTTPException):
            return self.send_json(502, {"error": "No se pudo contactar el navegador"})
        self.send_response(status)
        for name, value in upstream_headers:
            if name.lower() in ("content-length", "connection", "transfer-encoding", "date", "server", "keep-alive", "x-frame-options", "content-security-policy"):
                continue
            self.send_header(name, value)
        self._mks_same_origin_frame = True
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)
        return True

    def browser_app_websocket(self):
        """Tunel WebSocket crudo hacia noVNC, tras validar sesion y origen."""
        origin = self.headers.get("Origin", "").rstrip("/")
        if origin and not hmac.compare_digest(origin, PUBLIC_ORIGIN):
            return self.send_json(403, {"error": "Origen no permitido"})
        if not self.authenticated():
            return self.send_json(401, {"error": "Sesion no autenticada"})
        key = self.headers.get("Sec-WebSocket-Key", "")
        if not key:
            return self.send_json(400, {"error": "WebSocket no valido"})
        upstream = socket.create_connection((BROWSER_APP_HOST, BROWSER_APP_PORT), timeout=10)
        target = self.path[len(BROWSER_APP_PREFIX):] or "/"
        if not target.startswith("/"):
            upstream.close()
            return self.send_json(404, {"error": "Ruta no disponible"})
        # Conservar /websockify: es la ruta WebSocket del servidor noVNC.
        handshake = [
            "GET %s HTTP/1.1" % target,
            "Host: %s:%d" % (BROWSER_APP_HOST, BROWSER_APP_PORT),
            "Upgrade: websocket",
            "Connection: Upgrade",
            "Sec-WebSocket-Key: %s" % key,
            "Sec-WebSocket-Version: 13",
            "Origin: %s" % PUBLIC_ORIGIN,
            "",
            "",
        ]
        upstream.sendall("\r\n".join(handshake).encode("utf-8"))
        response = upstream.recv(4096)
        if b"101" not in response.split(b"\r\n")[0]:
            upstream.close()
            return self.send_json(502, {"error": "No se pudo abrir el navegador"})
        self.send_response(101, "Switching Protocols")
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", self.ws_accept(key))
        self.end_headers()
        self.wfile.flush()
        client = self.connection
        client.setblocking(False)
        upstream.setblocking(False)
        try:
            while True:
                readable, _, _ = select.select([client, upstream], [], [], 30)
                if not readable:
                    break
                for source in readable:
                    data = source.recv(65536)
                    if not data:
                        return True
                    (upstream if source is client else client).sendall(data)
        except (OSError, ValueError):
            pass
        finally:
            try:
                upstream.close()
            except OSError:
                pass
        return True

    def ws_accept(self, key):
        import base64
        digest = hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode("utf-8")).digest()
        return base64.b64encode(digest).decode("ascii")

    def do_GET(self):
        if self.path.startswith(BROWSER_APP_PREFIX + '/'):   # '/apps/browser.js' es un archivo estático de la app, no el proxy noVNC
            if self.headers.get("Upgrade", "").lower() == "websocket":
                return self.browser_app_websocket()
            return self.browser_app_request()
        path = urlsplit(self.path).path

        if path == "/terminal/ws":
            _mks_terminal_websocket(self)
            return

        if path == "/auth/session":
            authenticated = self.authenticated()
            session_user = ""
            if authenticated:
                with lock:
                    item = sessions.get(self.token()) or {}
                    session_user = item.get(SESSION_USER_KEY, "")
            self.send_json(200, {"authenticated": authenticated, "user": session_user})
            return

        if path == "/auth/users":
            # Lista publica minima: solo las cuentas autorizadas por root.
            users = authorized_users()
            self.send_json(200, {"users": users, "count": len(users)})
            return

        if path.startswith(APP_ICON_PREFIX):
            self.send_app_icon(path[len(APP_ICON_PREFIX):])
            return

        if path == "/api" or path.startswith("/api/"):
            if not self.authenticated():
                self.send_json(401, {"error": "Sesión no autenticada"})
                return
            allowed = (
                "/api/health", "/api/system/memory", "/api/files", "/api/trash",
                "/api/system/disk", "/api/fs/list", "/api/fs/file", "/api/fs/search",
                "/api/fs/disks", "/api/fs/trash", "/api/fs/download",
                "/api/system/info", "/api/system/cpu", "/api/system/network",
                "/api/system/audio", "/api/system/processes",
                "/api/system/filesystems", "/api/system/performance",
                "/api/system/users",
                "/api/system/apps",
                "/api/admin/users",
            )
            if path not in allowed:
                self.send_json(404, {"error": "Ruta API no disponible"})
                return
            try:
                with urlopen(API_ROOT + self.path, timeout=5) as response:
                    body = response.read()
                    status = response.status
                    content_type = response.headers.get("Content-Type", "application/json; charset=utf-8")
            except HTTPError as error:
                body, status = error.read(), error.code
                content_type = error.headers.get("Content-Type", "application/json; charset=utf-8")
                disposition = error.headers.get("Content-Disposition")
            except (URLError, TimeoutError, OSError):
                body, status = b'{"error":"API MKS no disponible"}', 502
                content_type = "application/json; charset=utf-8"
                disposition = None
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            if "disposition" in locals() and disposition:
                self.send_header("Content-Disposition", disposition)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        static_files = {
            "/", "/index.html",
            "/desktop.css", "/desktop.js",
            "/icons.json", "/aero-icons.css", "/sprite.svg", "/preview.html",
            "/vendor/xterm/xterm.css",
            "/vendor/xterm/xterm.js",
            "/vendor/xterm-fit/addon-fit.js",
            "/icons/aero-glass/icons.json",
            "/icons/aero-glass/aero-icons.css",
        }
        mks_icon = re.fullmatch(r"/icons/(mks-aero|mks-compact)/[A-Za-z0-9][A-Za-z0-9._-]*\.svg", path)
        # Pack de iconos Aero Glass (CC0): categorias strictly controladas.
        aero_icon = re.fullmatch(r"/icons/aero-glass/[a-z][a-z-]{1,20}/[A-Za-z0-9][A-Za-z0-9._-]*\.svg", path)
        mks_asset = re.fullmatch(r"/assets/[A-Za-z0-9][A-Za-z0-9._-]*\.(css|js)", path)
        aero_svg = re.fullmatch(r"/svg/[a-z-]+/[A-Za-z0-9._-]+\.svg", path)
        aero_app = re.fullmatch(r"/(apps|os|manual|extras)/[A-Za-z0-9._/-]+\.(js|css|html|md)", path)
        if path not in static_files and not mks_icon and not aero_icon and not mks_asset and not aero_svg and not aero_app:
            self.send_error(404, "Recurso no disponible")
            return
        # El manual y los extras se muestran dentro de iframes de la propia app (Ayuda):
        # permitir enmarcado SOLO del mismo origen (contra otros dominios sigue DENY).
        if path.startswith(("/manual/", "/extras/")) or path == "/preview.html":
            self._mks_same_origin_frame = True
        super().do_GET()

    def log_message(self, format, *args):
        print("%s - %s" % (self.address_string(), format % args))



# MKS_REAL_PTY_WS_V2
def _mks_terminal_websocket(self):
    import os, pty, fcntl, termios, struct, select
    import base64, hashlib, json, signal, socket, time

    def reject(status, message):
        try:
            self.send_error(status, message)
        except Exception:
            pass

    origin = self.headers.get("Origin", "").rstrip("/")
    expected = str(globals().get("PUBLIC_ORIGIN", "")).rstrip("/")
    if not expected or origin != expected:
        reject(403, "Origin no permitido")
        return
    try:
        if not self.authenticated():
            reject(401, "Sesión no autenticada")
            return
    except Exception:
        reject(401, "No se pudo validar la sesión")
        return

    if (self.headers.get("Upgrade", "").lower() != "websocket"
            or "upgrade" not in self.headers.get("Connection", "").lower()
            or self.headers.get("Sec-WebSocket-Version") != "13"):
        reject(400, "Handshake WebSocket inválido")
        return

    key = self.headers.get("Sec-WebSocket-Key", "")
    try:
        if len(base64.b64decode(key, validate=True)) != 16:
            raise ValueError()
    except Exception:
        reject(400, "Clave WebSocket inválida")
        return

    accept = base64.b64encode(hashlib.sha1(
        (key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode("ascii")
    ).digest()).decode("ascii")
    try:
        self.connection.sendall((
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\nConnection: Upgrade\r\n"
            "Sec-WebSocket-Accept: " + accept + "\r\n\r\n"
        ).encode("ascii"))
    except OSError:
        return

    self.close_connection = True
    conn = self.connection
    master = None
    pid = None
    reaped = False

    def send_frame(opcode, data=b""):
        if isinstance(data, str):
            data = data.encode("utf-8")
        size = len(data)
        if size < 126:
            header = bytes([128 | opcode, size])
        elif size <= 65535:
            header = bytes([128 | opcode, 126]) + struct.pack("!H", size)
        else:
            header = bytes([128 | opcode, 127]) + struct.pack("!Q", size)
        conn.sendall(header + data)

    def send_message(obj):
        send_frame(1, json.dumps(obj, ensure_ascii=False).encode("utf-8"))

    def exact(n):
        data = bytearray()
        while len(data) < n:
            chunk = conn.recv(n - len(data))
            if not chunk:
                raise ConnectionError()
            data.extend(chunk)
        return bytes(data)

    def receive_frame():
        conn.settimeout(5)
        try:
            a, b = exact(2)
            opcode = a & 15
            if a & 112:
                raise ValueError("Flags no admitidas")
            masked = bool(b & 128)
            size = b & 127
            if size == 126:
                size = struct.unpack("!H", exact(2))[0]
            elif size == 127:
                size = struct.unpack("!Q", exact(8))[0]
            if not masked or size > 65536:
                raise ValueError("Trama no válida")
            mask = exact(4)
            data = bytearray(exact(size))
            for i in range(size):
                data[i] ^= mask[i % 4]
            return opcode, bytes(data)
        finally:
            conn.settimeout(None)

    try:
        pid, master = pty.fork()
        if pid == 0:
            try:
                # La Terminal se ejecuta como el usuario elegido en el acceso,
                # siempre autorizado por root (grupo administrativo o root).
                session = sessions.get(self.token()) or {}
                target_user = session.get(SESSION_USER_KEY) or os.environ.get("MKS_SERVICE_USER", "ubuntu")
                if not re.fullmatch(r"[a-z][a-z0-9_-]{0,31}", target_user) and target_user != "root":
                    target_user = os.environ.get("MKS_SERVICE_USER", "ubuntu")
                try:
                    home = pwd.getpwnam(target_user).pw_dir
                except KeyError:
                    home = "/home/ubuntu"
                if not os.path.isdir(home):
                    home = "/home/ubuntu"
                os.chdir(home)
                env = os.environ.copy()
                env.update({
                    "HOME": home, "USER": target_user,
                    "LOGNAME": target_user, "SHELL": "/bin/bash",
                    "TERM": "xterm-256color",
                    "PATH": "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
                    "LANG": env.get("LANG", "C.UTF-8"),
                })
                shell = ["/bin/bash", "--noprofile", "--norc", "-i"]
                if target_user != os.environ.get("MKS_SERVICE_USER", "ubuntu"):
                    # sudo sin contrasena para las cuentas autorizadas.
                    shell = ["/usr/bin/sudo", "-n", "-u", target_user, "--"] + shell
                os.execvpe(shell[0], shell, env)
            except Exception:
                os._exit(127)

        os.set_blocking(master, False)
        fcntl.ioctl(master, termios.TIOCSWINSZ,
                    struct.pack("HHHH", 24, 80, 0, 0))
        send_message({"type": "status", "message": "Shell Linux conectada."})
        last_activity = time.monotonic()
        last_auth_check = last_activity

        while True:
            ready, _, _ = select.select([conn, master], [], [], 0.5)

            if time.monotonic() - last_auth_check >= 5:
                if not self.authenticated():
                    try:
                        send_message({"type": "status", "message": "Sesión finalizada. Cerrando terminal."})
                    except OSError:
                        pass
                    break
                last_auth_check = time.monotonic()

            if conn in ready:
                opcode, raw = receive_frame()
                last_activity = time.monotonic()
                if opcode == 8:
                    try:
                        send_frame(8, raw[:125])
                    except OSError:
                        pass
                    break
                if opcode == 9:
                    send_frame(10, raw[:125])
                    continue
                if opcode != 1:
                    continue

                try:
                    msg = json.loads(raw.decode("utf-8"))
                except (ValueError, UnicodeDecodeError):
                    send_message({"type": "error", "message": "Mensaje inválido"})
                    continue
                if not isinstance(msg, dict):
                    continue

                if msg.get("type") == "input":
                    data = msg.get("data", "")
                    if isinstance(data, str) and len(data) <= 16384:
                        os.write(master, data.encode("utf-8"))
                elif msg.get("type") == "resize":
                    try:
                        cols = max(20, min(300, int(msg.get("cols", 80))))
                        rows = max(5, min(100, int(msg.get("rows", 24))))
                        fcntl.ioctl(master, termios.TIOCSWINSZ,
                                    struct.pack("HHHH", rows, cols, 0, 0))
                        os.kill(pid, signal.SIGWINCH)
                    except (ValueError, TypeError, OSError):
                        pass

            if master in ready:
                try:
                    data = os.read(master, 8192)
                    if not data:
                        break
                    send_message({
                        "type": "output",
                        "data": data.decode("utf-8", errors="replace")
                    })
                    last_activity = time.monotonic()
                except BlockingIOError:
                    pass
                except OSError:
                    break

            if time.monotonic() - last_activity > 1800:
                try:
                    send_message({"type": "status",
                                  "message": "Sesión cerrada por inactividad."})
                except OSError:
                    pass
                break

            try:
                ended, _ = os.waitpid(pid, os.WNOHANG)
                if ended:
                    reaped = True
                    break
            except ChildProcessError:
                reaped = True
                break

    except (ConnectionError, OSError, ValueError, socket.timeout):
        pass
    finally:
        if master is not None:
            try:
                os.close(master)
            except OSError:
                pass
        if pid is not None and not reaped:
            try:
                os.kill(pid, signal.SIGTERM)
                for _ in range(10):
                    ended, _ = os.waitpid(pid, os.WNOHANG)
                    if ended:
                        reaped = True
                        break
                    time.sleep(0.1)
                if not reaped:
                    os.kill(pid, signal.SIGKILL)
                    os.waitpid(pid, 0)
            except (OSError, ChildProcessError):
                pass



host = os.environ.get("MKS_WEB_HOST", "127.0.0.1")
port = int(os.environ.get("MKS_WEB_PORT", "8767"))
server = ThreadingHTTPServer((host, port), MKSHandler)
server.daemon_threads = True
print(f"MKS Web autenticado escuchando en {host}:{port}", flush=True)
server.serve_forever()
