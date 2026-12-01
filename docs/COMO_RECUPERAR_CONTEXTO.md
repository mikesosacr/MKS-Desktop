# Cómo recuperar el contexto y restaurar MKS Desktop

## 1. Respaldo integral verificado

- Directorio: `/home/ubuntu/mks-backups/integral-20261130-194122`
- Copia independiente: `/home/ubuntu/mks-backups/mks-integral-20261130-194122.tar.gz`
- SHA-256: `ba5ba5b6338698943761109986fb882fc3ad9fb0fb271969535c4e2a76eefdc1`

Incluye código y recursos desplegados (con cambios y archivos sin seguimiento), API Rust y binario, datos de `mks-files`, documentación, unidades systemd, `Caddyfile`, estado Git, parches, versiones y hashes. **No** incluye la credencial privada de login: permanece fuera del respaldo.

### Verificación

```bash
cd /home/ubuntu/mks-backups/integral-20261130-194122
sha256sum -c SHA256SUMS
gzip -t payload/*.tar.gz
tar -tzf payload/mks-desktop.tar.gz | head
```

### Restauración en aislamiento (recomendada antes de tocar producción)

```bash
TMP=$(mktemp -d /home/ubuntu/mks-restore-test.XXXXXX)
tar -xzf /home/ubuntu/mks-backups/integral-20261130-194122/payload/mks-desktop.tar.gz -C "$TMP"
diff -q /home/ubuntu/mks-desktop/index.html "$TMP/mks-desktop/index.html"
python3 -c 'import ast,sys;ast.parse(open(sys.argv[1]).read())' "$TMP/mks-desktop/mks_web.py"
rm -rf "$TMP"   # solo tras validar la ruta temporal
```

## 2. Niveles de recuperación

- **Nivel A — último bloque:** restaurar solo los archivos del bloque fallido desde `/home/ubuntu/mks-backups/bloque-<n>-<tema>-<fecha>/`.
- **Nivel B — último bloque estable:** identificar el commit o la copia de bloque con pruebas aprobadas antes del fallo.
- **Nivel C — estado inicial:** el respaldo integral anterior.

Antes de revertir: determinar qué archivos pertenecen al bloque, conservarlos, y nunca restaurar un bloque antiguo sobre una base de datos o configuración que haya evolucionado.

## 3. Restauración integral autorizada

1. Crear una copia del estado actual que se quiere conservar (`mks-backups/pre-restauracion-<fecha>`).
2. Detener solo los servicios afectados:
   ```bash
   sudo systemctl stop mks-desktop.service mks-api.service
   ```
3. Mover (no borrar) las rutas actuales:
   ```bash
   mv /home/ubuntu/mks-desktop /home/ubuntu/mks-desktop.pre-restauracion
   ```
4. Extraer el payload del respaldo en `/home/ubuntu`.
5. Restaurar las unidades desde `config/systemd/` con `sudo cp -a` y ejecutar `sudo systemctl daemon-reload`.
6. **No** restaurar la credencial desde el respaldo: la existente debe permanecer y conservar sus permisos.
7. `Caddyfile`: restaurar solo si el fallo afecta a Caddy y sin perder sitios añadidos después.
8. Reiniciar, esperar readiness y verificar:
   ```bash
   sudo systemctl start mks-api.service mks-desktop.service
   curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8765/
   curl -sS http://127.0.0.1:8766/api/health
   ss -lntp | grep -E '8765|8766'
   journalctl -u mks-desktop.service -n 30 --no-pager
   ```

## 4. Diagnóstico rápido

```bash
systemctl is-active mks-desktop.service mks-api.service caddy.service
curl -sS -D - -o /dev/null http://127.0.0.1:8765/
curl -sS http://127.0.0.1:8766/api/health
ss -lntp | grep -E '8765|8766'
sudo -n caddy validate --config /etc/caddy/Caddyfile
cd /home/ubuntu/mks-api && cargo test --locked
```

## 5. Después de restaurar

Ejecutar `tests/api-security.py` en el VPS y la suite de navegador descrita en `tests/README.md`, y contrastar con `docs/PRUEBAS_Y_EVIDENCIAS.md`.
