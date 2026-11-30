# MKS Desktop: definición del proyecto

## Propósito

Crear un entorno de escritorio web ligero para administrar e interactuar con funciones seleccionadas de un servidor Linux desde una interfaz visual familiar. El proyecto prioriza utilidad real, seguridad, bajo consumo de recursos y una instalación fácil de reproducir.

## Visión

Evolucionar por etapas desde una interfaz web con información real hacia un entorno de administración más completo, sin asumir que una interfaz visual equivale a un escritorio Linux completo.

## Principios

1. Funcionalidad verificable: distinguir funciones reales de demostraciones.
2. Seguridad por defecto: exponer lo mínimo y limitar el acceso a los recursos.
3. Persistencia: los datos del usuario sobreviven a actualizaciones y reinstalaciones.
4. Instalación nativa: Python, Rust/Cargo y systemd; Docker no es necesario.
5. Simplicidad: no instalar servicios ni componentes ajenos al alcance.
6. Compatibilidad: no alterar innecesariamente la estética ni los controles existentes.
7. Recuperación: cambios respaldados, diagnóstico claro y procedimientos documentados.
8. Transparencia: documentar limitaciones, requisitos y riesgos.

## Usuarios previstos

- Propietarios y administradores de servidores Linux que necesitan una interfaz web ligera.
- Personas que prefieren explorar información del sistema mediante ventanas visuales.
- Desarrolladores que quieran ampliar el escritorio de manera gradual y controlada.

## Alcance actual

### Incluido

- Escritorio web inspirado en la estética Aero.
- Ventanas, minimización, restauración, maximización y cierre.
- Puente HTTP Python.
- API Rust local.
- Listado de archivos y carpetas dentro de bibliotecas aprobadas.
- Navegación anidada con validación de rutas.
- Información de memoria y disco.
- Estado de los servicios y comunicación con la API.
- Servicios systemd nativos.

### Fuera del alcance actual

- Un sistema operativo o entorno gráfico Linux completo.
- Ejecución de comandos arbitrarios en el servidor.
- Exploración de todo el sistema de archivos.
- Escritura, borrado o movimiento general de archivos desde el explorador.
- Escaneo real de redes.
- Autenticación multiusuario completa y gestión avanzada de permisos.
- Una garantía de seguridad para exposición pública sin una capa de acceso apropiada.

## Arquitectura de ejecución

### Interfaz

`index.html` contiene la interfaz del escritorio. Debe conservarse la experiencia visual existente y no presentar como reales funciones que no lo sean.

### Puente web

`mks_web.py` sirve la interfaz y reenvía las rutas API permitidas a `http://127.0.0.1:8766`. Su puerto se configura con `MKS_WEB_HOST` y `MKS_WEB_PORT`.

### API

`src/main.rs` implementa la API en Rust. Debe escuchar solo en loopback. La raíz de archivos actual es `/home/ubuntu/mks-files`. El código valida los componentes de ruta y la ruta canónica para impedir escapar de la biblioteca.

### Persistencia

La biblioteca de archivos es independiente del código. Una actualización no debe borrarla, vaciarla ni cambiar recursivamente los permisos de su contenido.

## Despliegue de referencia

En el servidor de referencia:

- Código web: `/home/ubuntu/mks-desktop`
- Proyecto Rust: `/home/ubuntu/mks-api`
- Biblioteca persistente: `/home/ubuntu/mks-files`
- Puerto web: `8765`
- Puerto API: `127.0.0.1:8766`
- Servicios: `mks-desktop.service` y `mks-api.service`

Estas rutas documentan el despliegue actual. Antes de generalizar la instalación a otros usuarios o distribuciones, hay que parametrizar y probar las rutas en el código Rust y en el instalador.

## Criterios de aceptación

Una instalación se considera operativa cuando:

1. Ambos servicios están activos.
2. La interfaz devuelve HTTP 200.
3. La ruta de salud responde correctamente.
4. El explorador lista una carpeta autorizada.
5. Las métricas de memoria y disco responden.
6. La API no escucha en una interfaz pública.
7. Una ruta de escape es rechazada.
8. Los archivos existentes sobreviven a una actualización.
9. El procedimiento no requiere Docker.
10. Los errores se pueden diagnosticar mediante los registros de systemd.
