# Contexto y continuidad — MKS Desktop

**Última actualización:** 30 de noviembre de 2026
**Servidor:** `servermks` · `ubuntu@129.153.217.162`
**Interfaz pública:** `https://129.153.217.162/`
**Puertos internos:** web `127.0.0.1:8765` · API `127.0.0.1:8766`

## Qué es MKS Desktop

Escritorio web ligero con identidad visual MKS Aero, inspirado en la profundidad y comodidad de los escritorios clásicos, sin utilizar marcas ni recursos propietarios ajenos. Se ejecuta sobre Python estándar, una API Rust local y Caddy.

## Arquitectura

| Componente | Ruta | Servicio | Función |
|---|---|---|---|
| Frontend + puente web | `/home/ubuntu/mks-desktop` | `mks-desktop.service` | `index.html`, `mks_web.py`, SVG y XTerm local |
| API de datos y sistema | `/home/ubuntu/mks-api` | `mks-api.service` | Archivos, papelera, memoria, disco, salud |
| Archivos administrados | `/home/ubuntu/mks-files` | — | Bibliotecas del usuario y `.Papelera` |
| Proxy HTTPS | `/etc/caddy/Caddyfile` | `caddy.service` | TLS y proxy hacia `127.0.0.1:8765` |

## Estado actual verificado

- Los tres servicios están `active` y habilitados.
- `8765` y `8766` escuchan solo en loopback; el acceso externo es por HTTPS/443.
- Autenticación por cookie `HttpOnly; Secure; SameSite=Strict`, PBKDF2-HMAC-SHA256 (600 000 iteraciones) y credencial cargada por systemd.
- Explorador, papelera y terminal operan contra backend real.
- Diálogos Aero propios (`mksAeroAsk`, `mksAeroInput`, `mksAeroInfo`, `mksAeroToast`) sin diálogos nativos.
- Identidad SVG MKS propia; no quedan logos ni textos de marca ajenos en el frontend.

## Reglas de continuidad

1. Leer `docs/ESTADO_ACTUAL.md` y `docs/CONTINUIDAD_Y_BITACORA.md` antes de intervenir.
2. Crear respaldo de bloque antes de modificar y verificar su sintaxis.
3. Mantener la lista blanca de recursos estáticos al añadir archivos.
4. No tocar la credencial ni los drop-ins sensibles sin copia y justificación.
5. Ejecutar las pruebas de `tests/README.md` y `cargo test --locked` antes de cerrar un bloque.

## Documentos

- `docs/ESTADO_ACTUAL.md` — inventario y limitaciones vigentes.
- `docs/DECISIONES_TECNICAS.md` — decisiones y sus motivos.
- `docs/CONTINUIDAD_Y_BITACORA.md` — historial de bloques y errores aprendidos.
- `docs/COMO_RECUPERAR_CONTEXTO.md` — recuperación y reversión.
- `docs/PRUEBAS_Y_EVIDENCIAS.md` — resultados de aceptación.
