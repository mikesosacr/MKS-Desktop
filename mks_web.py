#!/usr/bin/python3
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from pathlib import Path
from urllib.parse import urlsplit
from http.cookies import SimpleCookie
from collections import defaultdict, deque
import os, json, time, re, hmac, hashlib, secrets, threading

WEB_ROOT = "/home/ubuntu/mks-desktop"
API_ROOT = "http://127.0.0.1:8766"
PUBLIC_ORIGIN = "https://129.153.217.162"
COOKIE = "mks_session"
IDLE_TIMEOUT = 1800
MAX_SESSION_AGE = 43200
LOGIN_WINDOW = 300
LOGIN_MAX_ATTEMPTS = 5
sessions = {}
attempts = defaultdict(deque)
lock = threading.Lock()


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
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_ROOT, **kwargs)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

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

        # Las operaciones de archivos solo se admiten desde la interfaz autorizada.
        api_post_routes = ("/api/files/action", "/api/trash/restore", "/api/trash/delete")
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

        if path not in ("/auth/login", "/auth/logout"):
            self.send_json(404, {"error": "Ruta no disponible"})
            return
        if not self.origin_ok():
            self.send_json(403, {"error": "Origen no permitido"})
            return

        if path == "/auth/logout":
            token = self.token()
            with lock:
                sessions.pop(token, None)
            cookie = (("Set-Cookie", f"{COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict"),)
            self.send_json(200, {"ok": True, "authenticated": False}, cookie)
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
        except (ValueError, UnicodeDecodeError):
            self.send_json(400, {"error": "Solicitud no válida"})
            return

        if not verify_password(password):
            self.send_json(401, {"error": "Contraseña incorrecta"})
            return

        token = secrets.token_urlsafe(32)
        now = time.time()
        with lock:
            sessions[token] = {"created": now, "last": now}
            attempts.pop(self.client_address[0], None)
        cookie = (("Set-Cookie",
                   f"{COOKIE}={token}; Path=/; Max-Age={MAX_SESSION_AGE}; HttpOnly; Secure; SameSite=Strict"),)
        self.send_json(200, {"ok": True, "authenticated": True}, cookie)

    def do_GET(self):
        path = urlsplit(self.path).path

        if path == "/auth/session":
            self.send_json(200, {"authenticated": self.authenticated()})
            return

        if path == "/api" or path.startswith("/api/"):
            if not self.authenticated():
                self.send_json(401, {"error": "Sesión no autenticada"})
                return
            allowed = ("/api/health", "/api/system/memory", "/api/files", "/api/trash", "/api/system/disk")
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
            except (URLError, TimeoutError, OSError):
                body, status = b'{"error":"API MKS no disponible"}', 502
                content_type = "application/json; charset=utf-8"
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        parts = [p for p in path.split("/") if p]
        if (any(p.startswith(".") for p in parts) or path.endswith(".py")
                or ".backup" in path or path.endswith((".bak", ".old", ".orig", ".tmp"))):
            self.send_error(404, "Recurso no disponible")
            return
        super().do_GET()

    def log_message(self, format, *args):
        print("%s - %s" % (self.address_string(), format % args))


host = os.environ.get("MKS_WEB_HOST", "127.0.0.1")
port = int(os.environ.get("MKS_WEB_PORT", "8767"))
server = ThreadingHTTPServer((host, port), MKSHandler)
server.daemon_threads = True
print(f"MKS Web autenticado escuchando en {host}:{port}", flush=True)
server.serve_forever()
