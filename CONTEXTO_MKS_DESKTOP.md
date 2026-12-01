# Contexto de continuidad — MKS Desktop

> Documento de entrada. La documentación completa y vigente está en `docs/`.
> Última actualización: 30 de noviembre de 2026.

## Identidad y alcance

MKS Desktop es un escritorio web ligero para administrar un VPS: archivos, papelera, información real del sistema y terminal Linux. Interfaz propia MKS Aero, sin logotipos ni recursos de terceros.

- Web: `https://129.153.217.162/` · código en `/home/ubuntu/mks-desktop`
- API Rust: `/home/ubuntu/mks-api` · datos en `/home/ubuntu/mks-files`
- Servicios: `mks-desktop.service`, `mks-api.service`, `caddy.service`
- Puertos internos: `127.0.0.1:8765` (web) y `127.0.0.1:8766` (API, nunca público)

## Estado verificado

Sesión con cookie segura, Explorador y papelera funcionales contra backend real, Terminal PTY real con cierre y revocación, Equipo/Monitor con datos reales, diálogos Aero propios, iconografía SVG MKS, lista blanca de recursos estáticos, cabeceras anti-framing y API Rust con 5 pruebas unitarias.

## Documentación

- `docs/CONTEXTO_Y_CONTINUIDAD.md` — contexto y reglas de continuidad.
- `docs/ESTADO_ACTUAL.md` — inventario funcional y limitaciones.
- `docs/DECISIONES_TECNICAS.md` — decisiones y motivos.
- `docs/CONTINUIDAD_Y_BITACORA.md` — historial, errores aprendidos.
- `docs/COMO_RECUPERAR_CONTEXTO.md` — respaldo, verificación y restauración.
- `docs/PRUEBAS_Y_EVIDENCIAS.md` — resultados de aceptación.
- `tests/README.md` — cómo repetir las pruebas.

## Respaldo integral verificado

`/home/ubuntu/mks-backups/integral-20261130-194122` y copia `mks-integral-20261130-194122.tar.gz` (SHA-256 `ba5ba5b6338698943761109986fb882fc3ad9fb0fb271969535c4e2a76eefdc1`).

## Cómo verificar

```bash
systemctl is-active mks-desktop.service mks-api.service caddy.service
curl -sS -o /dev/null -w '%{http_code}\n' https://129.153.217.162/
curl -sS http://127.0.0.1:8766/api/health
ss -lntp | grep -E '8765|8766'
cd /home/ubuntu/mks-api && cargo test --locked
```

## Antes de modificar

Crear respaldo del bloque en `/home/ubuntu/mks-backups/`, validar sintaxis, ejecutar pruebas específicas, verificar readiness HTTP tras reiniciar y documentar el resultado. No borrar respaldos, archivos sin seguimiento ni datos del usuario.
