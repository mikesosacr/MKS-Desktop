#!/usr/bin/python3
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import urlopen
from urllib.error import HTTPError, URLError
from functools import partial
from pathlib import Path
from urllib.parse import urlsplit
import os

WEB_ROOT = "/home/ubuntu/mks-desktop"
API_ROOT = "http://127.0.0.1:8766"

class MKSHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_ROOT, **kwargs)

    def do_GET(self):
        parsed = urlsplit(self.path)

        if parsed.path == "/api" or parsed.path.startswith("/api/"):
            if parsed.path not in (
                "/api/health",
                "/api/system/memory",
                "/api/files",
                "/api/system/disk",
            ):
                self.send_error(404, "Ruta API no disponible")
                return

            try:
                with urlopen(API_ROOT + self.path, timeout=5) as response:
                    body = response.read()
                    status = response.status
                    content_type = response.headers.get(
                        "Content-Type", "application/json; charset=utf-8"
                    )
            except HTTPError as error:
                body = error.read()
                status = error.code
                content_type = error.headers.get(
                    "Content-Type", "application/json; charset=utf-8"
                )
            except (URLError, TimeoutError, OSError):
                body = b'{"error":"API MKS no disponible"}'
                status = 502
                content_type = "application/json; charset=utf-8"

            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return

        # No publicar respaldos, archivos ocultos ni código del servidor.
        parts = [part for part in parsed.path.split("/") if part]
        blocked = (
            any(part.startswith(".") for part in parts)
            or parsed.path.endswith(".py")
            or ".backup" in parsed.path
            or parsed.path.endswith((".bak", ".old", ".orig", ".tmp"))
        )
        if blocked:
            self.send_error(404, "Recurso no disponible")
            return

        return super().do_GET()

    def log_message(self, format, *args):
        print("%s - %s" % (self.address_string(), format % args))

host = os.environ.get("MKS_WEB_HOST", "127.0.0.1")
port = int(os.environ.get("MKS_WEB_PORT", "8767"))

server = ThreadingHTTPServer((host, port), MKSHandler)
print(f"MKS Web escuchando en {host}:{port}", flush=True)
server.serve_forever()
