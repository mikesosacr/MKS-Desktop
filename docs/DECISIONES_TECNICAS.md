# Decisiones técnicas — MKS Desktop

## D-01 — Mantener Python + Rust + Caddy

Se conserva la arquitectura ligera existente. No se introduce Docker ni un entorno gráfico de escritorio. Motivo: ya operaba, es ligera y separar UI, datos y TLS aporta límites de seguridad claros.

## D-02 — API en loopback, proxy único

`mks-api` escucha solo en `127.0.0.1:8766`; Caddy publica únicamente `127.0.0.1:8765`. Motivo: la API no implementa autenticación propia y no debe quedar expuesta.

## D-03 — Sesión en el puente web

El puente Python gestiona sesión, PBKDF2, Origin y cookies; la API Rust queda como servicio interno de datos. Motivo: centraliza la frontera de autenticación y reduce el riesgo de exponer la API.

## D-04 — Lista blanca de recursos estáticos

Antes se servía cualquier archivo del directorio salvo bloqueos por extensión. Ahora solo se permiten `index.html`, SVG en `icons/mks-aero/` y `vendor/xterm*`. Motivo: los respaldos, fuentes y `node_modules` no deben ser públicos.

## D-05 — Shell PTY real en la Terminal

La Terminal usa un PTY de Bash por WebSocket, no una simulación ni una lista blanca de comandos. Motivo: el requisito es una terminal Linux real. Riesgo aceptado y mitigado: sesión autenticada, usuario `ubuntu`, sin privilegios elevados, Origin obligatorio, cierre por logout y límite de inactividad.

## D-06 — Revalidación periódica de sesión en WebSocket

El servidor comprueba la sesión cada 5 s y cierra la shell al revocarla. Motivo: el handshake solo valida al inicio y una sesión expirada no debe conservar una shell.

## D-07 — Diálogos Aero propios

`mksAeroAsk`, `mksAeroInput`, `mksAeroInfo` y `mksAeroToast` usan `textContent`, foco contenido, Escape/Enter y no dependen de diálogos nativos. Motivo: coherencia visual, control de foco y ausencia de inconsistencias entre navegadores.

## D-08 — Identidad MKS propia

Se crea una familia SVG con volumen, iluminación y reflejos. La marca anterior de cuatro colores y los emojis principales se retiraron. Motivo: identidad reconocible sin copiar logotipos ni recursos propietarios.

## D-09 — Sistema visual por variables y capa final

El CSS acumulado se conserva por compatibilidad, pero se aplica una capa MKS Aero V2 con variables comunes para color, cristal, bordes, sombras, radios, tipografía, espaciado y estados. Motivo: obtener coherencia sin reescribir y arriesgar los contratos JavaScript.

## D-10 — Ticket único de navegación en el Explorador

Carpeta, Disco y Red comparten `explorer.request`; la última vista solicitada gana. Motivo: evitar que respuestas lentas sobrescriban la vista actual.

## D-11 — Pruebas unitarias de rutas Rust

La API tiene 5 pruebas para raíces autorizadas, segmentos `.`/`..`, traversal codificado, nombres y decodificación. Motivo: convertir el conocimiento de seguridad en una comprobación preventiva repetible.

## D-12 — Cabeceras HTTP de alcance limitado

Se añaden `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'` y `Permissions-Policy` para cámara/micrófono/geolocalización. Motivo: endurecer sin romper los scripts y estilos inline actuales.
