# Instalación y actualización

## Requisitos

- Ubuntu Linux con systemd.
- Acceso sudo para instalar unidades y dependencias.
- Git.
- Python 3.
- Rust y Cargo compatibles con las dependencias del proyecto.
- Conectividad a GitHub y a los registros de paquetes durante la instalación inicial.
- Puertos locales disponibles para el puente web y la API.

Docker, Docker Compose, OpenTune, Node.js y npm no son requisitos de ejecución de la aplicación. Node.js solo podría utilizarse opcionalmente para pruebas de navegador si se configura esa herramienta de desarrollo.

## Instalación desde cero

```bash
git clone https://github.com/mikesosacr/MKS-Desktop.git
cd MKS-Desktop
bash scripts/install.sh
```

El instalador está dirigido al despliegue de referencia bajo `/home/ubuntu`. Antes de usarlo en otra cuenta o distribución, hay que revisar y parametrizar las rutas.

## Qué hace el instalador

- Comprueba las herramientas y los archivos requeridos.
- Guarda una copia del código existente y de las unidades de servicio cuando corresponde.
- Instala la interfaz y el puente web.
- Prepara el proyecto Rust y compila la API.
- Crea las carpetas de biblioteca que falten, sin vaciar las existentes.
- Instala las unidades systemd nativas.
- Configura el puente en el puerto 8765 y la API en loopback, puerto 8766.
- Habilita y reinicia los servicios de MKS.
- Ejecuta comprobaciones HTTP básicas.

El instalador no debe eliminar datos personales, borrar otros proyectos, cambiar Caddy ni modificar SoftAppStore.

## Verificación

```bash
sudo systemctl is-active mks-api.service mks-desktop.service
bash scripts/healthcheck.sh
```

Si una comprobación falla:

```bash
sudo journalctl -u mks-api.service -n 80 --no-pager
sudo journalctl -u mks-desktop.service -n 80 --no-pager
sudo ss -lntp | grep -E '8765|8766'
```

## Actualización

Desde una copia limpia del repositorio:

```bash
git pull --ff-only
bash scripts/update.sh
```

La actualización respalda los archivos de código y las unidades de servicio antes de instalarlos. No debe sobrescribir ni eliminar la biblioteca persistente.

No se recomienda actualizar directamente desde una copia Git que contenga cambios locales sin revisarlos primero.

## Recuperación

Las copias de seguridad del despliegue de referencia se guardan en `/home/ubuntu/mks-backups/`. Verifique el directorio de respaldo y su contenido antes de restaurar.

## Desinstalación

```bash
bash scripts/uninstall.sh
```

La desinstalación detiene y deshabilita los servicios de MKS, y retira sus unidades systemd. Por seguridad, conserva el código instalado, los datos del usuario y los respaldos. Su eliminación manual es una operación independiente que debe revisarse expresamente.
