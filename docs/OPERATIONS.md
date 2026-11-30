# Operación y diagnóstico

## Servicios

- `mks-desktop.service`: puente HTTP y entrega de la interfaz.
- `mks-api.service`: API Rust local.

## Comandos habituales

```bash
sudo systemctl status mks-desktop.service mks-api.service --no-pager
sudo systemctl restart mks-api.service mks-desktop.service
sudo journalctl -u mks-api.service -n 80 --no-pager
sudo journalctl -u mks-desktop.service -n 80 --no-pager
sudo ss -lntp | grep -E '8765|8766'
```

## Endpoints

```bash
curl -i http://127.0.0.1:8765/
curl -i http://127.0.0.1:8765/api/health
curl -i 'http://127.0.0.1:8765/api/files?path=Escritorio'
curl -i http://127.0.0.1:8765/api/system/memory
curl -i http://127.0.0.1:8765/api/system/disk
```

## Diagnóstico por síntomas

### API de archivos devuelve error

Compruebe que `/home/ubuntu/mks-files` existe, que el usuario del servicio puede leerlo y que la unidad systemd permite acceso de solo lectura. No desactive las protecciones de systemd sin identificar la causa.

### Puerto ocupado

Identifique el proceso con `ss -lntp`. No mate procesos ajenos a MKS para liberar el puerto sin averiguar qué aplicación sirven.

### Servicio no inicia

Revise `systemctl status` y `journalctl`. Verifique el binario de Rust, el manifiesto Cargo, los permisos y la ruta de trabajo.

### Cambios no aparecen

Compruebe qué archivo está sirviendo el servicio y reinicie el servicio MKS correspondiente después de verificar la actualización.

## Persistencia

La biblioteca `/home/ubuntu/mks-files` y los respaldos `/home/ubuntu/mks-backups` deben permanecer separados del código. No incluirlos en el repositorio.
