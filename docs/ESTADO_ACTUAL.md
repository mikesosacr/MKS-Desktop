# Estado actual — MKS Desktop

**Fecha:** 30 de noviembre de 2026 · **Fuente de verdad:** código y servicios desplegados.

## Servicios

| Servicio | Estado | Puerto | Observaciones |
|---|---|---|---|
| `mks-desktop.service` | activo | `127.0.0.1:8765` | Python 3.14, `NoNewPrivileges`, `ProtectSystem=strict`, drop-ins de red/credencial/terminal |
| `mks-api.service` | activo | `127.0.0.1:8766` | Rust release, `ProtectSystem=strict`, `ProtectHome=read-only`, escritura solo en `mks-files` |
| `caddy.service` | activo | `80/443` | TLS y proxy a `127.0.0.1:8765`; conserva además otros sitios del servidor |

## Inventario funcional

| Función | Estado | Evidencia |
|---|---|---|
| HTTPS y proxy | operativa | HTTP 200 externo; configuración Caddy válida |
| Login/logout y cookie | operativa | Login real; cookie `HttpOnly`, `Secure`, `SameSite=Strict` |
| Bloqueo y opciones de sesión | operativa | Panel por teclado, foco contenido, logout y recuperación tras 401 |
| Ventanas: abrir/cerrar/minimizar/maximizar/mover | operativa | Probado en Explorador y Bienvenida |
| Barra de tareas | operativa | Restauración, foco y estado activo |
| Menú Inicio | operativa | Abre, filtra y usa iconos SVG propios |
| Explorador | operativa | Datos reales, historial, búsqueda, vista de disco/red honesta |
| Nueva carpeta / renombrar | operativa | Diálogos Aero + API + refresco |
| Papelera: mover/restaurar/borrar | operativa | Confirmación y borrado definitivo con verificación de estado |
| Arrastrar a Papelera | operativa | Arrastre real con confirmación y actualización |
| Terminal Linux | operativa | Shell PTY por WebSocket, entrada/salida, Ctrl+C, cierre y logout |
| Monitor | operativa | Datos reales de `/proc/meminfo`, actualización cada 15 s |
| Equipo | operativa | Memoria, disco, API y almacenamiento reales |
| Accesos directos | operativa | Creación, renombrado, persistencia y apertura por Enter/Espacio |
| Notificaciones y diálogos | operativa | Componentes Aero propios; sin `alert/confirm/prompt` |
| Adaptación de pantalla | operativa | 1920×1080, 1366×768, 1280×720, 1024×768 y 800×600 |
| Seguridad de archivos | operativa | Traversal, `.`/`..`, symlinks, nombres, JSON, Origin y sesión bloqueados |
| Recursos estáticos | operativa | Lista blanca: página, SVG MKS y tres recursos XTerm |
| Pruebas Rust | operativa | 5 pruebas unitarias aprobadas, sin advertencias |

## Unidades systemd: repositorio frente al VPS

`deploy/mks-desktop.service` y `deploy/mks-api.service` son las **unidades base** sin secretos. El VPS las combina con drop-ins root-only que no se versionan:

- `mks-desktop.service.d/10-private.conf` — red y aislamiento.
- `mks-desktop.service.d/20-auth.conf` — credencial de login cargada por systemd (`LoadCredential`), nunca copiada al repositorio ni a los respaldos.
- `mks-desktop.service.d/30-terminal-native.conf` — ajustes necesarios para la shell PTY real.
- `mks-api.service.d/30-files.conf` — escritura limitada a `/home/ubuntu/mks-files`.

La API Rust del repositorio (`src/main.rs`) está alineada con la que está desplegada en `/home/ubuntu/mks-api`, incluida la validación estricta de rutas y sus pruebas unitarias.

## Respaldo de release del estado final

- Directorio: `/home/ubuntu/mks-backups/release-20261130-235552`
- Copia portable: `/home/ubuntu/mks-backups/mks-release-20261130-235552.tar.gz` (SHA-256 `939d8f6d19f45d40ac6cbb04542823b76a4a3a6cc946333a6cc7c10cc0f759c0`)
- Verificación: `gzip -t`, `tar -tzf`, `SHA256SUMS` y extracción aislada con comparación de los archivos críticos.
- Los commits verificados están en el repositorio del VPS; la publicación en `origin/master` está pendiente de credenciales de GitHub en ese servidor.

## Limitaciones y riesgos declarados

1. **La Terminal es una shell Bash completa** para la sesión autenticada. Es una decisión de producto consciente; el servicio se ejecuta como `ubuntu`, sin root. El drop-in `30-terminal-native.conf` relaja `ProtectSystem`/`ProtectHome` respecto a la unidad base para permitir PTY.
2. **La API Rust no pertenece al repositorio Git de `mks-desktop`.** Su fuente se conserva en `/home/ubuntu/mks-api/src/main.rs` y en los respaldos de bloque.
3. **Las pruebas de navegador se ejecutan desde una estación con Brave**, no en el VPS (no hay navegador instalado allí). Los scripts están en `tests/`.
4. **Red es una vista informativa**: no se ejecuta descubrimiento de red, por decisión de seguridad.
5. Los archivos de usuario solo pueden renombrarse o moverse dentro de las bibliotecas aprobadas; no hay copia de seguridad de contenido de usuario ni transferencia de archivos por HTTP.
6. Las imágenes se listan pero no tienen vista previa ni descarga.

## No verificado

- Rendimiento sostenido de una sesión de terminal durante operaciones del sistema de larga duración (horas).
- Comportamiento en navegadores distintos de Brave/Chromium reciente.
- Restauración integral en un servidor nuevo (solo se probó restauración aislada de archivos).

## Estado Git observado antes de esta transformación

Rama `master`, commit base `e0064abc874342686193fa2e0b38a15915269807`, con `index.html` y `mks_web.py` modificados y numerosos recursos/respaldos sin seguimiento. Todos esos archivos se conservaron; solo se versionaron los archivos del bloque verificado.

## Actualizacion 2 de diciembre de 2026 (bloques 49-54)

- `mks-browser.service` activo: Brave en Xvfb, x11vnc y noVNC solo en loopback (`5900`, `6080`).
- Ventana **Navegador** operativa con cliente noVNC autenticado en `/apps/browser/`.
- El Panel de control aplica fondo, tema, icono grande, auto-ocultar barra y modo sin efectos.
- El tema oscuro cubre de forma global todas las ventanas (contraste WCAG sin infracciones).
- La barra de tareas responde a clic simple en el reloj, menu contextual y Mostrar escritorio.
- La API Rust y la Terminal no se modificaron en estos bloques.

### Actualizacion 2 de diciembre de 2026 (bloques 55-57)

- Los programas instalados muestran su icono real del servidor (indice de
  `/usr/share/icons` y `/usr/share/pixmaps` construido en la API Rust).
- La bandeja del sistema tiene panel rapido con el estado real de red y audio,
  insignias de estado y boton de Mostrar escritorio.
- Las aplicaciones graficas del menu Inicio se lanzan en la sesion virtual
  (DISPLAY :99) y se manejan desde la ventana Navegador (noVNC).
