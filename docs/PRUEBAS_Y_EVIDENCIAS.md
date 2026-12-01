# Pruebas y evidencias — MKS Desktop

**Ejecución final:** 30 de noviembre de 2026 · VPS `servermks` · navegador Brave/Chromium 1366×768 y matriz adicional.

## Interfaz

| Prueba | Resultado | Evidencia |
|---|---|---|
| Carga HTTPS y pantalla de acceso | APROBADA | HTTP 200, `title=MKS Desktop`, sesión `authenticated:false` |
| Login real y cookie | APROBADA | `HttpOnly`, `Secure`, `SameSite=Strict` |
| Apertura/cierre/minimizar/maximizar/mover | APROBADA | Bloques 02, 05 |
| Barra de tareas y foco | APROBADA | Restauración y estado activo |
| Iconos y recursos | APROBADA | Todos los SVG cargan; sin errores de red |
| Diálogos Aero | APROBADA | Ask/Input/Info/Toast; sin diálogos nativos |
| Identidad MKS | APROBADA | Sin marca de cuatro colores, texto ajeno ni emojis principales |
| Adaptación | APROBADA | 1920×1080, 1366×768, 1280×720, 1024×768, 800×600 |

## Archivos y papelera

| Prueba | Resultado |
|---|---|
| Listado real y navegación | APROBADA |
| Nueva carpeta | APROBADA |
| Renombrado | APROBADA |
| Cancelación de eliminación | APROBADA (conserva el elemento) |
| Envío a papelera | APROBADA |
| Restauración | APROBADA |
| Borrado definitivo con confirmación | APROBADA |
| Arrastre a papelera | APROBADA |
| Estado final sin artefactos de prueba | APROBADA (`files:0, trash:0`) |
| Traversal, `.`/`..`, symlink, nombres ocultos, JSON inválido | APROBADA (rechazados) |
| Origen incorrecto y sesión ausente | APROBADA (403/401) |

## Terminal y sistema

| Prueba | Resultado |
|---|---|
| WebSocket XTerm conectado | APROBADA |
| Entrada/salida, Ctrl+C y `pwd` | APROBADA |
| 3 ciclos abrir/cerrar sin huérfanos | APROBADA |
| Logout cierra shell y socket | APROBADA |
| Monitor con datos reales | APROBADA |
| Equipo con datos reales | APROBADA |

## Seguridad, servicios y rendimiento

| Prueba | Resultado |
|---|---|
| API solo en loopback | APROBADA (`8766` no alcanzable desde Internet) |
| Lista blanca estática (21 rutas) | APROBADA |
| Cabeceras anti-framing/permisos | APROBADA |
| `cargo test --locked` | APROBADA (5/5, sin advertencias) |
| Compilación release y readiness | APROBADA |
| Servicios activos y sin errores nuevos | APROBADA |
| Carga de interfaz | APROBADA (≈2,0–3,2 s hasta `networkidle` en la matriz) |
| Dependencias | APROBADA (sin paquetes pesados nuevos; XTerm local ya presente) |

## Consolidación del repositorio

| Prueba | Resultado |
|---|---|
| Integración con `origin/master` | APROBADA (merge `--no-ff`, conflictos resueltos de forma explícita) |
| Integridad de `index.html` y `mks_web.py` tras el merge | APROBADA (SHA-256 idéntico al de los respaldos de bloque) |
| `cargo test --locked` en el repositorio | APROBADA (5/5) |
| Respaldo de release | APROBADA (verificación y restauración aislada) |
| `git push origin master` | NO PUBLICADO: el VPS no tiene credenciales de GitHub; `master` queda 5 commits por delante |

## No verificado

- Sesión de terminal sostenida durante operaciones de sistema de horas.
- Navegadores no Chromium.
- Restauración integral sobre un servidor nuevo (solo restauración aislada de archivos).

## Notas de ejecución

- Las pruebas de navegador usan `MKS_TEST_PASSWORD` solo como variable de entorno; no hay credenciales en el repositorio.
- Todos los artefactos creados por las pruebas se limpian al finalizar; se verificó que no quedan elementos de prueba en `Documentos` ni en la papelera.
- Un `502` observado justo después de un reinicio fue una carrera de arranque; la validación estándar espera un HTTP 200 antes de continuar.
