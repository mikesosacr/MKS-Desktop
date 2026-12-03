# AGENTS.md — MKS Desktop

## Alcance

Servidor: `ubuntu@129.153.217.162` · proyecto: `/home/ubuntu/mks-desktop` (proyecto principal y único sitio público).

**Antes de hacer cualquier cosa, lee `CONTEXTO_MKS_DESKTOP.md`** (arquitectura, reglas de limpieza, comandos de verificación).

## Reglas obligatorias

1. La carpeta del proyecto se mantiene **limpia**: nada de respaldos, capturas, scripts de prueba, zips, logs ni fixtures. Todo eso vive en `/home/ubuntu/mks-backups` (una sola carpeta).
2. Todos los respaldos en `/home/ubuntu/mks-backups`: `bloque-<n>-<tema>-<fecha>/`, `proyecto/`, `capturas-antiguas/`, `mks-voable-<fecha>.tar.gz` + `.sha256`, `mks-ext-*.tar.gz` + `.sha256`.
3. `desktop.css` es la copia literal del paquete Aero Glass: **no se edita**. Las diferencias de MKS van en `assets/mks-ext.css`.
4. El escritorio se sirve **solo en `/`**. No publicar rutas `/ext/*` ni copias paralelas del escritorio.
5. No instalar infraestructura de pruebas en el VPS (noVNC, Xvfb, Brave, Playwright, fixtures). Verificar desde el PC con el protocolo DevTools de Chromium.
6. No exponer `127.0.0.1:8766` ni `127.0.0.1:8770`, no relajar Origin, no guardar secretos en el código o la documentación.
7. Lista blanca de recursos estáticos en `mks_web.py`: `/`, `/index.html`, `/desktop.css`, `/desktop.js`, `/assets/*.(css|js)`, `/icons/aero-glass/<cat>/*.svg`, `/icons/mks-aero|mks-compact/*.svg`, `/vendor/xterm*`.
8. Reiniciar solo el servicio afectado: Python → `mks-desktop.service`; Rust → `cargo build --release --locked` + `mks-api.service`; Caddy → `caddy validate` antes de `reload`.
9. Después de cada reinicio, esperar readiness HTTP 200.
10. `cargo test --locked` antes de reconstruir la API Rust.
11. No usar `git reset --hard` ni `git clean`. Borrados con `git rm` para conservar el historial.
12. Un commit por bloque verificado, en español, describiendo lo verificado.

## Verificación mínima de un bloque

```bash
node --check /home/ubuntu/mks-desktop/desktop.js
python3 -m py_compile /home/ubuntu/mks-desktop/mks_web.py
systemctl is-active mks-desktop.service mks-api.service mks-privileged.service mks-updater.service caddy
curl -sS -o /dev/null -w '%{http_code}\n' https://129.153.217.162/
curl -sS http://127.0.0.1:8766/api/health
```

## Limpieza al terminar cada bloque

```bash
cd /home/ubuntu/mks-desktop
git status --short           # no debe quedar basura sin seguimiento
ls -la                       # sin *.backup*, *.pre-*, *.png, *.log, tests/, target/
du -sh /home/ubuntu/mks-backups
```

## Documentación

- `CONTEXTO_MKS_DESKTOP.md` — entrada obligatoria: arquitectura y reglas.
- `INSTRUCTIVO-ACTUALIZACIONES.md` — cómo generar y aplicar paquetes de actualización.
- `docs/` — documentación técnica vigente.
