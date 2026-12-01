# Pruebas de aceptación de MKS Desktop

## Requisitos

- Node.js y `playwright-core` 1.65.1. Ejecuta `npm install` en la raíz del repositorio: `node_modules/` no se versiona.
- Un navegador Chromium/Brave. En Windows, el valor por defecto es Brave; se puede cambiar con `MKS_BROWSER_PATH`.
- La contraseña de sesión solo como variable de entorno: `MKS_TEST_PASSWORD`.

```bash
export MKS_TEST_PASSWORD='...'
export MKS_BASE_URL='https://129.153.217.162'
export MKS_BROWSER_PATH='/ruta/a/chromium'
```

Nunca escribir la contraseña en un archivo, comando versionado o registro.

## Scripts

| Script | Cobertura |
|---|---|
| `acceptance-files.cjs` | Crear, renombrar, mover a papelera, restaurar y borrar definitivamente; diálogos y limpieza |
| `acceptance-terminal.cjs` | WebSocket, entrada/salida, cierre de sockets y revocación por logout |
| `acceptance-session.cjs` | Login, bloqueo, foco, panel de sesión, logout con fallo de red y recuperación tras 401 |
| `acceptance-welcome.cjs` | Bienvenida, preferencias y accesos personalizados por teclado |
| `acceptance-explorer.cjs` | Ayuda, estados, carreras de navegación y arrastre a papelera |
| `acceptance-responsive.cjs` | Matriz 1920×1080, 1366×768, 1280×720, 1024×768 y 800×600 |
| `acceptance-errors.cjs` | Errores del servidor (validación, duplicado, red), avisos visibles y botones rehabilitados |
| `acceptance-system-labels.cjs` | Datos reales de Equipo, precisión de etiquetas e indicadores accesibles de la bandeja |
| `api-security.py` | Operaciones reales y bloqueos de seguridad de la API (se ejecuta en el VPS y limpia sus artefactos) |

## Ejecución

```bash
node tests/acceptance-files.cjs
node tests/acceptance-terminal.cjs
node tests/acceptance-session.cjs
node tests/acceptance-welcome.cjs
node tests/acceptance-explorer.cjs
node tests/acceptance-responsive.cjs
```

Cada script escribe un JSON con el detalle de comprobaciones y termina con código distinto de cero si algo falla.

## API Rust

```bash
cd /home/ubuntu/mks-api
cargo test --locked
cargo build --release --locked
```
