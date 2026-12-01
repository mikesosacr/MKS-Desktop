# AGENTS.md — MKS Desktop

## Alcance

Servidor: `ubuntu@129.153.217.162` · proyecto: `/home/ubuntu/mks-desktop` · API: `/home/ubuntu/mks-api` · datos: `/home/ubuntu/mks-files`.

## Reglas obligatorias

1. La fuente de verdad es el código y el comportamiento desplegados; la documentación se actualiza después de verificar.
2. Antes de cada bloque: copia de seguridad en `/home/ubuntu/mks-backups/bloque-<n>-<tema>-<fecha>`, validación de sintaxis y prueba específica.
3. No borrar respaldos, archivos sin seguimiento, datos de `mks-files` ni trabajo previo del usuario.
4. No exponer `127.0.0.1:8766`, no relajar Origin, no guardar secretos en HTML/JS/documentación, no usar `alert`, `confirm`, `prompt`, `eval` ni `shell=True` con entrada de usuario.
5. Los recursos servidos por HTTP están limitados a una lista blanca: `index.html`, SVG de `icons/mks-aero/` y las tres librerías locales de XTerm.
6. Reiniciar solo el servicio afectado: Python → `mks-desktop.service`; Rust → recompilar `--release --locked`, `mks-api.service`.
7. Después de un reinicio, esperar readiness HTTP 200; un servicio `active` no implica que la interfaz esté lista.
8. Ejecutar `cargo test --locked` antes de reconstruir la API Rust.
9. No usar `git reset --hard`, `git clean` ni borrados indiscriminados.
10. No publicar commits a medias. Cada commit debe describir un bloque verificado.

## Pruebas

- Frontend: `tests/README.md` (Playwright + Brave, requiere `MKS_TEST_PASSWORD` en el entorno, nunca en archivos).
- API y seguridad: `tests/api-security.py` (se ejecuta en el VPS y limpia sus propios artefactos).
- API Rust: `cargo test --locked` en `/home/ubuntu/mks-api`.
- HTTP: comprobación de cabeceras, lista blanca y puertos loopback.

## Recuperación

El punto integral verificado se describe en `docs/COMO_RECUPERAR_CONTEXTO.md`. Los respaldos de bloque permiten revertir solo el bloque fallido.
