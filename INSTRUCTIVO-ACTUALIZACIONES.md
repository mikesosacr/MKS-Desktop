# INSTRUCTIVO — Sistema de actualizaciones de MKS Desktop (aero-desktop)

Fecha: 2026-12-03 · VPS: `ubuntu@129.153.217.162` · Sitio: `https://129.153.217.162`

---

## 1. Cómo está construido MKS Desktop (mapa real del VPS)

```
                        Internet
                           │  80/443
                         Caddy  (/etc/caddy/Caddyfile, servicio caddy.service, usuario caddy)
                           │
        ┌──────────────────┼──────────────────────────────┐
        │ site 129.153.217.162 (y softappstore.duckdns.org → 8092) │
        ▼                  ▼                              ▼
  /ext/aero-desktop/*  /api/update/*              resto de rutas
  file_server          reverse_proxy                      │
  root /var/lib/mks-ext  127.0.0.1:8770                  ▼
  (extension           mks-updater.service         reverse_proxy
   instalada)          (python ~/mks-updater/     127.0.0.1:8765
                       mks_updater.py serve)             │
                                                    mks-desktop.service
                                                    python3 ~/mks-desktop/mks_web.py
                                                    WEB_ROOT=/home/ubuntu/mks-desktop
                                                    │  ┌─ estáticos (whitelist: /, index.html,
                                                    │     /assets/*, /icons/*, /vendor/xterm/*)
                                                    │  ├─ /api/* ──proxy──▶ 127.0.0.1:8766
                                                    │  │            mks-api.service (binario Rust,
                                                    │  │            fuentes en ~/mks-desktop/src/*.rs)
                                                    │  │            rutas: /api/fs/*, /api/system/*, /api/admin/*
                                                    │  ├─ /auth/login|logout|users|avatar|session
                                                    │  │     (cookie mks_session, usuarios autorizados por root)
                                                    │  └─ /terminal/ws (PTY via websocket, sudo -n -u <user>)
                                                    └─ mks-privileged.service: helper root por socket
                                                       /run/mks-privileged.sock (auditado en
                                                       /var/log/mks-privileged.log)
```

### Servicios systemd activos

| Servicio | Puerto/socket | Qué hace |
|---|---|---|
| `caddy.service` | 80, 443 | Proxy inverso público. Sirve `/ext/*` estático y `/api/update/*` al updater; todo lo demás a 8765 |
| `mks-desktop.service` | 127.0.0.1:8765 | Puente web Python (`mks_web.py`): sirve el escritorio, hace de proxy a la API y del login |
| `mks-api.service` | 127.0.0.1:8766 | API Rust: archivos, sistema, admin de usuarios |
| `mks-privileged.service` | `/run/mks-privileged.sock` | Acciones root (usuarios autorizados, avatares) |
| `mks-updater.service` | 127.0.0.1:8770 | Instalador de paquetes de extensión (ver §3) |

### Carpetas clave

| Ruta | Contenido |
|---|---|
| `/home/ubuntu/mks-desktop/` | Proyecto principal (repo git, `master`) |
| `/var/lib/mks-ext/aero-desktop/` | Extensión **instalada** (lo que se sirve en `/ext/aero-desktop/`) |
| `/home/ubuntu/update/` | Zips pendientes de aplicar |
| `/home/ubuntu/update/applied/` | Zips ya aplicados (archivados) |
| `/home/ubuntu/update/history.json`, `update.log` | Historial de instalaciones |
| `/home/ubuntu/mks-backups/` | Respaldos `.tar.gz` + `.sha256` antes de cada install (rollback) |
| `/home/ubuntu/mks-updater/mks_updater.py` | Instalador/servidor del updater |
| `/etc/mks-desktop/update.token` | Token root:ubuntu 0640 (fuente) |
| `/home/ubuntu/.mks-update.token` | Copia legible por el servicio (ubuntu:ubuntu 0600) |

---

## 2. Reparaciones hechas en esta instalación (no repetir estos errores)

1. **Token ilegible por el servicio** — `/etc/mks-desktop/update.token` es `root:ubuntu 0640`,
   pero el unit usaba `ProtectSystem=strict` sin grupo suplementario y fallaba con
   `PermissionError`. **Solución aplicada**: el servicio lee `/home/ubuntu/.mks-update.token`
   (copia `ubuntu:ubuntu 0600`) y lleva `SupplementaryGroups=ubuntu`.
2. **404 en `/ext/*` con `handle` + path matcher** — Caddy agrupaba los `handle` en un
   grupo no terminal y el `file_server` recibía el path completo (`root + /ext/aero-desktop/...`
   no existe). **Solución aplicada**: bloque `route { ... }` con `uri strip_prefix /ext`,
   `root * /var/lib/mks-ext` y `file_server`, antes del `reverse_proxy 127.0.0.1:8765`
   general. El bloque quedó así:

   ```caddyfile
   129.153.217.162 {
       tls { issuer acme { profile shortlived } }
       route {
           @ext path /ext/aero-desktop/*
           handle @ext {
               uri strip_prefix /ext
               root * /var/lib/mks-ext
               file_server
           }
           @upd path /api/update/*
           reverse_proxy @upd 127.0.0.1:8770
           reverse_proxy 127.0.0.1:8765
       }
   }
   ```
3. **Unit del updater** (`/etc/systemd/system/mks-updater.service`):

   ```ini
   [Service]
   User=ubuntu
   Group=ubuntu
   SupplementaryGroups=ubuntu
   WorkingDirectory=/home/ubuntu/mks-updater
   ExecStart=/usr/bin/python3 /home/ubuntu/mks-updater/mks_updater.py serve --token-file /home/ubuntu/.mks-update.token --port 8770
   Restart=on-failure
   RestartSec=3
   NoNewPrivileges=true
   ProtectSystem=strict
   ReadWritePaths=/var/lib/mks-ext /home/ubuntu/update /home/ubuntu/mks-backups
   ```

   Backups del Caddyfile quedan en `/etc/caddy/Caddyfile.backup-updater-*`.

---

## 3. Cómo armar un paquete de actualización correcto

Se usa `make_release.py` (en tu PC, junto a este instructivo). Convierte una carpeta
fuente en `<id>-<version>.zip` con `manifest.json` interno (sha256 de cada archivo).

```bash
# notes.json (opcional): {"notes": ["..."], "new_features": [{"name": "...", "description": "..."}]}
python make_release.py CARPETA_FUENTE --id aero-desktop --version 1.2.0 --notes notes.json --out dist
# genera: dist/aero-desktop-1.2.0.zip
```

### Reglas que el paquete DEBE cumplir (el updater las verifica y rechaza si no)

- `manifest.json` en la raíz del zip con: `id`, `name`, `version` (`X.Y.Z`, **estrictamente
  mayor** que la instalada), `date`, `host.api`, `notes`, `new_features`, y `files`:
  lista de `{path, sha256}` (sha256 del contenido; `size` opcional).
- Extensiones permitidas: `.html .css .js .mjs .svg .json .png .jpg .jpeg .webp .woff2 .ico .md .txt`.
  **Nada de `.py`, `.php`, `.sh`, ejecutables.**
- Rutas relativas seguras: sin `/` inicial, sin `..`, sin backslash, sin NUL (anti zip-slip).
- Sin enlaces simbólicos.
- Cada archivo del zip debe estar en el manifest y su hash debe coincidir.
- Total ≤ 50 MB.
- No eliminar más de la mitad de los archivos existentes (a menos que el manifest ponga
  `allow_mass_removal: true`).
- La carpeta fuente debe ser **solo archivos de la extensión**: el zip NO debe traer
  `manifest.json` propio (make_release lo genera); si lo trae, se ignora/sobrescribe al armar.

### Flujo de despliegue

1. En tu PC: editar la carpeta fuente → `python make_release.py ... --version NUEVA`.
2. Subir el zip a `~/update/` del VPS (SFTP/FileZilla como `ubuntu`; la carpeta debe ser
   `ubuntu:ubuntu` — si quedó en root, `sudo chown -R ubuntu:ubuntu ~/update`). **No descomprimir.**
3. Esperar ≥5 s (el updater ignora archivos con mtime reciente) y consultar:
   `https://129.153.217.162/api/update/status` → debe mostrar `pending` con el `diff`
   (added/modified/removed). Si aparece en `invalid`, lee el `error`.
4. Instalar con el token:
   ```bash
   TOKEN=$(sudo cat /etc/mks-desktop/update.token)   # en el VPS
   curl -sk -X POST https://129.153.217.162/api/update/install \
        -H "X-Update-Token: $TOKEN" -H 'Content-Type: application/json' \
        -d '{"zip":"aero-desktop-1.2.0.zip"}'
   ```
   o desde la UI del escritorio (`/ext/aero-desktop/index.html`, gestor de
   Actualizaciones, pega el token una vez por sesión).
5. Verificar: `GET /api/update/status` → `installed.version` nueva; el zip pasó a
   `~/update/applied/`; hay respaldo `mks-ext-aero-desktop-<vieja>-<ts>.tar.gz` + `.sha256`
   en `~/mks-backups/`; `history.json` registró el evento.
6. **Rollback** si algo falla:
   `curl -sk -X POST .../api/update/rollback -H "X-Update-Token: $TOKEN" -d '{}'`
   restaura el último respaldo (verifica su sha256 antes de aplicarlo).

### Endpoints del updater (127.0.0.1:8770, expuestos por Caddy en `/api/update/*`)

| Método | Ruta | Auth | Uso |
|---|---|---|---|
| GET | `/api/update/status` | no (sólo versiones/diff) | ver instalado + pending + invalid |
| GET | `/api/update/history` | token | historial |
| POST | `/api/update/install` | token | body `{"zip":"nombre.zip"}` |
| POST | `/api/update/rollback` | token | body `{}` |

El token viaja en el header `X-Update-Token` (comparación con `hmac.compare_digest`).
`updater-client.js` (dentro de la extensión) expone `window.MKSUpdate` con
`status/history/install/rollback/watch` y guarda el token en `sessionStorage`.

---

## 4. Estado actual verificado (2026-12-03)

- Extensión instalada: **aero-desktop 1.1.0** (220 archivos, sha256 verificados 220/220).
- `/ext/aero-desktop/*` sirve 200 en index.html, desktop.css, desktop.js,
  updater-client.js, manifest.json, icons.json, aero-icons.css, sprite.svg y los
  **210 iconos** del mapa `window.ICONS` (0 rotos).
- `GET /api/update/status` → `{"installed":{"version":"1.1.0"},"pending":null,"invalid":[]}`.
- `GET /api/update/history` sin token → 403; con token → historial OK.
- `POST /api/update/install` sin token → 403.
- MKS Desktop principal (`/`, `/assets/*`, `/api/*` con 401 sin sesión) intacto.
- Flujo probado localmente con `make_release.py` + `mks_updater.py`: build → status con
  diff → install (con backup `.tar.gz+.sha256`) → rollback → rechazo de versión menor →
  rechazo de zip alterado (hash). **Todas las pruebas pasaron.**

---

## 5. Notas de seguridad

- `/ext/aero-desktop/*` es **público** (el login de MKS es cookie dentro de `mks_web.py`;
  Caddy no la valida en esa ruta). Solo expone estáticos. Si se quiere proteger, pasar
  `/ext/*` por el chequeo de sesión de MKS en `mks_web.py`.
- El token de actualización vive en `/etc/mks-desktop/update.token` (root:ubuntu 0640) y su
  copia operativa en `~/.mks-update.token` (0600). No exponerlo en el cliente salvo para
  pegarlo en el gestor.
- El updater escucha solo en 127.0.0.1:8770; Caddy es la única puerta.
- Respaldo automático antes de cada install; rollback con verificación sha256.
- `cups` (631) escucha en 0.0.0.0: si no se usa impresión en red,
  `sudo systemctl disable --now cups cups-browsed`.
