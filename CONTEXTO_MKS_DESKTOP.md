# CONTEXTO MKS DESKTOP — reglas para cualquier agente o IA

> Documento de entrada obligatorio. **Léelo antes de tocar nada en el VPS.**
> Última actualización: 3 de diciembre de 2026 (bloque 69).

---

## 1. Qué es MKS Desktop

MKS Desktop es **el proyecto principal** y el único sitio público del VPS:

- Web: `https://129.153.217.162/` → `mks-desktop.service` → `mks_web.py` (Python, 127.0.0.1:8765)
- API: `mks-api.service` (Rust, 127.0.0.1:8766) — archivos, sistema, usuarios
- Privilegios: `mks-privileged.service` (socket `/run/mks-privileged.sock`, log `/var/log/mks-privileged.log`)
- Proxy: `caddy.service` (80/443) → 127.0.0.1:8765; `/api/update/*` → 127.0.0.1:8770
- Actualizador: `mks-updater.service` (127.0.0.1:8770) — **apunta al proyecto principal**:
  `--ext-dir /home/ubuntu/mks-desktop --id mks-desktop`

La interfaz es el shell **Aero Glass** del paquete `aero-desktop fused`:
`index.html` + `desktop.css` (copia literal del paquete) + `desktop.js` (el shell del paquete
adaptado al backend real) + `assets/mks-ext.css` (piezas propias de MKS: sesión, tarjetas de
sistema, papelera, terminal, calendario, actualizaciones).

`desktop.css` **no se edita**: es la referencia visual y debe permanecer idéntico al paquete.
Las diferencias de MKS van en `assets/mks-ext.css`.

---

## 2. Reglas obligatorias de limpieza

Estas reglas existen porque el proyecto se ensuciaba con cada bloque:

1. **La carpeta `/home/ubuntu/mks-desktop` se mantiene limpia.** Solo código y documentación
   del proyecto. Nada de capturas, scripts de prueba, zips, logs ni copias de respaldo.
2. **Todos los respaldos viven en `/home/ubuntu/mks-backups`** (una sola carpeta):
   - `mks-voable-<fecha>.tar.gz` + `.sha256` → punto de restauración completo.
   - `bloque-<n>-<tema>-<fecha>/` → respaldo puntual de un bloque.
   - `proyecto/` → copias de archivos que estaban sueltos en el proyecto.
   - `capturas-antiguas/` → imágenes de verificación de versiones anteriores.
   - `mks-ext-*.tar.gz` + `.sha256` → respaldos automáticos del actualizador.
3. **Prohibido dejar dentro del proyecto**: `*.backup*`, `*.pre-*`, `*.block*`, `*.png`,
   `*.log`, `tests/`, `target/`, `node_modules/`, zips, fixtures de prueba o scripts de
   Playwright. Si hacen falta, van a `tools/` (herramientas reales) o a `~/mks-backups`.
4. **Prohibido instalar infraestructura de pruebas en el VPS**: noVNC, Xvfb, Brave, Chromium,
   Playwright, servidores fixture. Verificar con el protocolo DevTools de Chromium desde el PC
   (`audit/block*/cdp_*.js`), no dejandoBinarios en el servidor.
5. **Nada de rutas `/ext/*`**: el escritorio se sirve en la raíz `/`. No se publican sitios
   paralelos ni copias del escritorio en otra ruta.
6. **Los secretos no se escriben en el proyecto** (tokens, contraseñas, hashes). El token del
   actualizador vive en `/etc/mks-desktop/update.token` (root:ubuntu 0640) y su copia operativa
   en `~/.mks-update.token` (0600).
7. **Reiniciar solo el servicio afectado**: Python → `mks-desktop.service`; Rust → `cargo build
   --release --locked` + `mks-api.service`; Caddy → `caddy validate` antes de `reload`.
8. **Esperar readiness HTTP 200** después de cada reinicio; `active` no implica listo.
9. **No usar `git reset --hard` ni `git clean`.** Los borrados se hacen con `git rm` para que
   queden en el historial.
10. **Un commit por bloque verificado**, con mensaje en español y descripción de lo verificado.

---

## 3. Antes de cada bloque

```bash
mkdir -p /home/ubuntu/mks-backups/bloque-<n>-<tema>-$(date +%Y%m%d-%H%M%S)
cp -a /home/ubuntu/mks-desktop/index.html \
      /home/ubuntu/mks-desktop/desktop.css \
      /home/ubuntu/mks-desktop/desktop.js \
      /home/ubuntu/mks-desktop/mks_web.py \
      /home/ubuntu/mks-backups/bloque-<n>-<tema>-$(date +%Y%m%d-%H%M%S)/
```

Validar sintaxis antes de reiniciar:

```bash
node --check /home/ubuntu/mks-desktop/desktop.js
python3 -m py_compile /home/ubuntu/mks-desktop/mks_web.py
```

Verificar después:

```bash
systemctl is-active mks-desktop.service mks-api.service mks-privileged.service mks-updater.service caddy
curl -sS -o /dev/null -w '%{http_code}\n' https://129.153.217.162/
curl -sS -o /dev/null -w '%{http_code}\n' https://129.153.217.162/desktop.js
curl -sS http://127.0.0.1:8766/api/health
```

---

## 4. Mapa del código

| Ruta | Contenido |
|---|---|
| `index.html` | estructura del shell Aero Glass (idéntica al paquete) + mapa `window.ICONS` |
| `desktop.css` | **copia literal** del paquete fused (no editar) |
| `desktop.js` | shell: ventanas, menú de inicio, menús contextuales, bandeja, sesión, apps |
| `assets/mks-ext.css` | piezas propias de MKS (sesión, tarjetas, papelera, terminal, calendario) |
| `mks_web.py` | puente web: sesión por cookie, proxy a la API, whitelist estática, WebSocket de terminal |
| `src/*.rs` | API Rust: `fsapi`, `sysinfo`, `admin`, `main` |
| `privileged/mks-privileged.py` | acciones root (usuarios autorizados, avatares) |
| `icons/aero-glass/` | pack de 210 iconos CC0 (el que usa el shell) |
| `vendor/xterm*` | terminal xterm (local, sin CDN) |
| `tools/make_release.py` | genera paquetes de actualización con `manifest.json` + sha256 |
| `deploy/` | unidades systemd de referencia |
| `docs/` | documentación técnica |

Rutas HTTP permitidas (whitelist de `mks_web.py`): `/`, `/index.html`, `/desktop.css`,
`/desktop.js`, `/assets/*.(css|js)`, `/icons/aero-glass/<cat>/<icon>.svg`,
`/icons/mks-aero|mks-compact/*.svg`, `/vendor/xterm/*`, `/vendor/xterm-fit/*`.

---

## 5. Actualizaciones

El proyecto se actualiza con paquetes `.zip` + `manifest.json` que administra
`mks-updater.service` (ver `INSTRUCTIVO-ACTUALIZACIONES.md`):

```bash
# en el PC, desde la carpeta fuente del proyecto
python tools/make_release.py /home/ubuntu/mks-desktop --id mks-desktop --version 1.2.1 --notes notes.json --out dist
# subir dist/mks-desktop-1.2.1.zip a ~/update/ y aplicar:
curl -sk -X POST https://129.153.217.162/api/update/install \
     -H "X-Update-Token: $(sudo cat /etc/mks-desktop/update.token)" \
     -H 'Content-Type: application/json' -d '{"zip":"mks-desktop-1.2.1.zip"}'
```

Reglas del paquete: extensiones `.html .css .js .mjs .svg .json .png .jpg .jpeg .webp .woff2
.ico .md .txt`; sin enlaces simbólicos; rutas relativas seguras; sha256 de cada archivo en el
manifest; versión `X.Y.Z` mayor que la instalada; total ≤ 50 MB.

---

## 6. Estado verificado (3 de diciembre de 2026)

- Login con selector de cuenta autorizada por root (root, ubuntu, mikesosacr) + avatar + clave.
- Escritorio con 7 accesos; Explorador sobre el FS real; Papelera real; Monitor/Red/Volumen con
  datos reales del VPS; Terminal con PTY real (`whoami` → usuario de la sesión).
- Menú de inicio de dos columnas con cristal; bandeja con reloj es-CR.
- Cero errores de consola y cero 404 en la carga del escritorio.
- Servicios activos: `mks-desktop`, `mks-api`, `mks-privileged`, `mks-updater`, `caddy`.
- `/ext/aero-desktop/` **eliminado** (404) y `/var/lib/mks-ext` borrado.
