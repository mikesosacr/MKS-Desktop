# MKS Desktop

MKS Desktop es un escritorio web ligero inspirado visualmente en Windows 7 Aero. Su objetivo es proporcionar una interfaz de escritorio accesible desde el navegador y conectarla gradualmente con funciones reales del servidor Linux.

**MKS Desktop se instala de forma nativa en Linux. Docker no es un requisito ni forma parte del procedimiento oficial de instalación. OpenTune no es una dependencia del proyecto.**

## Objetivos

- Mantener una interfaz visual coherente, ligera y accesible desde un navegador.
- Convertir funciones de demostración en funciones reales, verificables y documentadas.
- Ofrecer un explorador limitado a una biblioteca de archivos autorizada.
- Mostrar métricas reales de memoria y almacenamiento.
- Mantener una API privada y separada de la interfaz pública.
- Facilitar instalación, actualización, diagnóstico y recuperación.
- Evitar dependencias y servicios innecesarios.

## Estado funcional

La versión actual incluye:

- Escritorio web con ventanas, barra de tareas y menú de inicio.
- Explorador de archivos de solo lectura dentro de carpetas aprobadas.
- Navegación por carpetas, historial y búsqueda en la carpeta actual.
- Monitor de memoria del sistema.
- Información del almacenamiento y estado de la API.
- Puente HTTP escrito en Python.
- API local escrita en Rust.
- Servicios nativos administrados por `systemd`.

Consulta [Estado y arquitectura](docs/PROJECT.md) y [Instalación](docs/INSTALLATION.md).

## Arquitectura

| Componente | Tecnología | Puerto |
|---|---|---|
| Interfaz web | HTML, CSS y JavaScript | — |
| Puente HTTP | Python 3 | `8765`, configurable |
| API local | Rust, `tiny_http`, `serde_json` | `127.0.0.1:8766` |
| Gestión de procesos | systemd | — |
| Archivos del usuario | Directorio persistente | — |

La interfaz se sirve mediante el puente Python. El puente comunica las rutas `/api/` con la API Rust. La API escucha exclusivamente en loopback y no debe publicarse directamente en Internet.

## Instalación rápida

En Ubuntu con acceso administrativo, Git, Python 3 y Rust/Cargo instalados:

```bash
git clone https://github.com/mikesosacr/MKS-Desktop.git
cd MKS-Desktop
bash scripts/install.sh
```

El instalador configura servicios nativos. No utiliza Docker ni `docker compose`.

Requisitos y opciones: [Guía de instalación](docs/INSTALLATION.md).

## Operación

```bash
sudo systemctl status mks-api.service mks-desktop.service --no-pager
sudo systemctl restart mks-api.service mks-desktop.service
sudo journalctl -u mks-api.service -n 50 --no-pager
sudo journalctl -u mks-desktop.service -n 50 --no-pager
```

Verificación local:

```bash
curl -fsS http://127.0.0.1:8765/api/health
curl -fsS 'http://127.0.0.1:8765/api/files?path=Escritorio'
curl -fsS http://127.0.0.1:8765/api/system/memory
curl -fsS http://127.0.0.1:8765/api/system/disk
```

## Alcance y límites

MKS Desktop no es todavía un sistema operativo completo ni reemplaza un entorno gráfico Linux de escritorio. La interfaz se ejecuta en el navegador.

El explorador actual permite consultar archivos y carpetas, pero no ofrece operaciones generales para crear, editar, mover o eliminar archivos. El terminal visual es demostrativo: no debe ejecutar comandos arbitrarios en el servidor. El mensaje de red no representa un escaneo real.

Las futuras funciones de escritura o ejecución requerirán autenticación, autorización explícita, validación de rutas, protección contra solicitudes falsificadas, auditoría y pruebas de seguridad.

## Seguridad

- La API debe escuchar únicamente en `127.0.0.1:8766`.
- No se debe exponer el puerto `8766` en el firewall ni mediante un proxy público.
- El acceso público a la interfaz debe protegerse según el entorno de despliegue.
- El servicio debe ejecutarse con un usuario sin privilegios de administrador.
- La API solo debe leer dentro de la biblioteca configurada.
- No se debe añadir ejecución de comandos del sistema al terminal demostrativo.
- Nunca publicar contraseñas, tokens, claves privadas, archivos `.env` ni datos personales.
- Antes de actualizar, respaldar el código y las unidades de servicio.

Detalles: [Modelo de seguridad](docs/SECURITY.md).

## Estructura del repositorio

```text
.
├── index.html
├── mks_web.py
├── Cargo.toml
├── src/
│   └── main.rs
├── deploy/
│   ├── mks-api.service
│   └── mks-desktop.service
├── scripts/
│   ├── install.sh
│   ├── update.sh
│   ├── uninstall.sh
│   └── healthcheck.sh
├── docs/
│   ├── PROJECT.md
│   ├── INSTALLATION.md
│   ├── SECURITY.md
│   ├── ROADMAP.md
│   └── OPERATIONS.md
└── CONTEXTO_MKS_DESKTOP.md
```

## Contribuciones y cambios

- Documentar los cambios funcionales y sus limitaciones.
- Probar el código antes de publicarlo.
- No introducir dependencias innecesarias.
- No añadir Docker como requisito de MKS Desktop.
- Mantener las pruebas y capturas fuera del despliegue de producción.
- Nunca afirmar que una función está implementada sin comprobarla.

## Licencia

La licencia del proyecto debe establecerse explícitamente antes de distribuirlo como software libre. La presencia de un campo de licencia en los metadatos no sustituye una decisión de licencia válida.
