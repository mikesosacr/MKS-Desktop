# Continuidad y bitácora — MKS Desktop

## 30 de noviembre de 2026

### Punto de partida

- Auditoría real: proyecto `/home/ubuntu/mks-desktop`, API `/home/ubuntu/mks-api`, datos `/home/ubuntu/mks-files`.
- Servicios `mks-desktop`, `mks-api` y `caddy` activos; `8765` y `8766` solo en loopback.
- La documentación previa (`CONTEXTO_MKS_DESKTOP.md`) estaba desactualizada: describía una terminal de demostración y omitía la sesión, la papelera y la shell PTY ya existentes.
- Git: `master` sobre `e0064abc`, con `index.html` y `mks_web.py` modificados y numerosos archivos sin seguimiento. Todo se conservó.

### Respaldo

- Punto integral: `/home/ubuntu/mks-backups/integral-20261130-194122`.
- Copia independiente: `mks-integral-20261130-194122.tar.gz` (49 MB).
- SHA-256 de la copia: `ba5ba5b6338698943761109986fb882fc3ad9fb0fb271969535c4e2a76eefdc1`.
- Verificado con `gzip -t`, `tar -tzf`, `SHA256SUMS`, extracción aislada y comparación (`cmp`) de frontend, Python, fuente Rust y binario.

### Bloques verificados

| # | Tema | Resultado |
|---|---|---|
| 01 | Lista blanca de recursos estáticos | 21/21 comprobaciones |
| 02 | Diálogos Aero Ask/Input/Toast | Ciclo crear→renombrar→papelera→restaurar→borrar aprobado (14/14) |
| 03 | Ciclo de vida de Terminal | 3 ciclos abrir/cerrar + logout; 4 WebSockets cerrados, sin huérfanos |
| 04 | Sesión, bloqueo y 401 | 17/17 comprobaciones; foco contenido y logout con fallo de red informado |
| 05 | Bienvenida y accesos | 11/11; arrastre, preferencias y Enter/Espacio |
| 06 | Explorador | 10/10; ayuda real, estados, carreras y arrastre a papelera |
| 07a | Iconografía MKS | 7 SVG nuevos; sin marca provisional ni recursos rotos |
| 07b | Sistema visual MKS Aero V2 | Inicio, ventanas, Equipo, Monitor, Explorador y adaptación |
| 08 | Depuración de identidad | Sin texto ni marca ajena en el frontend |
| 09 | Cabeceras HTTP | Anti-framing y permisos verificados por HTTPS |
| 10 | Ventanas en viewport estrecho | 5/5 resoluciones aprobadas |
| 11–12 | Pruebas Rust y rutas estrictas | 5/5 unitarias; binario release reconstruido y reiniciado |

### Bloques 13–15 y consolidación del repositorio

| # | Tema | Resultado |
|---|---|---|
| 13 | Documentación y suite de aceptación | `docs/` (6 documentos), `AGENTS.md`, `.gitignore` y `tests/` (8 archivos) en el repositorio |
| 14 | Alineación de la API del repositorio | `src/main.rs` igual a la API desplegada; `cargo test --locked` 5/5 en el repositorio |
| 15 | Respaldo de release | `/home/ubuntu/mks-backups/release-20261130-235552` y `/home/ubuntu/mks-backups/mks-release-20261130-235552.tar.gz` (SHA-256 `939d8f6d19f45d40ac6cbb04542823b76a4a3a6cc946333a6cc7c10cc0f759c0`) verificados con gzip/tar, `SHA256SUMS` y restauración aislada |

**Integración con el remoto.** `origin/master` tenía dos commits posteriores (`a1b74b3`, `e75ad77`) que reordenaban el repositorio (`src/`, `scripts/`, `deploy/`, `package.json`, eliminación de `node_modules` versionado). Se integraron con `git merge --no-ff`. Los conflictos de `index.html`, `mks_web.py` y `.gitignore` se resolvieron conservando la versión verificada y desplegada; la integridad se comprobó por SHA-256 contra los respaldos de bloque (`INDEX_HTML_INTACTO`, `MKS_WEB_INTACTO`). Los iconos Tabler locales coincidían byte a byte con los del remoto, por lo que no hubo pérdida de archivos.

**Publicación pendiente por falta de credenciales.** `git push origin master` falló con `could not read Username for 'https://github.com'`. En el VPS no existe clave SSH de GitHub, ni helper de credenciales, ni `gh` CLI, ni token. No se intentaron elusiones ni se almacenaron secretos: `master` queda **5 commits por delante** de `origin/master` (`13e60a3`, `b65a1db`, `ac6acfc`, `26ce6be`, `f23a310`), con los cambios verificados y respaldados. Para publicar basta ejecutar `git push origin master` en `/home/ubuntu/mks-desktop` desde un entorno con credenciales de GitHub, o configurar `credential.helper`/una clave SSH en el VPS.

### Errores y aprendizajes

1. **Clave SSH rechazada.** La clave OpenSSH existente no autorizaba el VPS; la PPK suministrada sí. Se usó PuTTY y no se modificó ninguna credencial del servidor.
2. **Conversión PPK fallida.** `puttygen -O private-openssh` no generó el archivo esperado. Se abandonó esa vía y se mantuvo el uso verificado de PuTTY.
3. **CRLF al transportar scripts.** PowerShell añadió `\r`; los scripts posteriores se envían con `tr -d '\r'`.
4. **Script de navegador en ruta equivocada.** `MODULE_NOT_FOUND`; se corrigió la ubicación y se verificó el módulo.
5. **Comparación sensible a mayúsculas.** La Terminal estaba conectada, pero la prueba buscaba `Conectada`; se comparó en minúsculas.
6. **Marcador de edición ambiguo.** El mismo comentario aparecía en CSS y JavaScript. La modificación se canceló antes de escribir y se pasó a un contexto único.
7. **Patrones de indentación incorrectos.** Varios reemplazos se cancelaron sin escribir al no coincidir exactamente. Regla aprendida: inspeccionar `repr()` y usar el texto real.
8. **502 transitorio tras reinicio.** El servicio arrancó correctamente; el primer HTTPS fue 502 por la carrera de arranque. Se añadió espera de readiness HTTP.
9. **Superposición normal de ventanas en Playwright.** Las pruebas interceptaban clics; se enfocó la ventana mediante su botón real de barra de tareas.
10. **Espera de foco incompleta.** La primera pulsación de Tab ocurrió antes del `requestAnimationFrame`; se esperó explícitamente al avatar.
11. **Normalización de rutas Rust.** `Path::components()` omite `./`; se añadió rechazo textual de segmentos `.` y `..` para cumplir el contrato estricto.
12. **Cadena de comandos con `;`.** `cargo test` falló pero la cadena continuó por un `;` posterior. Se adoptó `set -e` y `&&` estricto para no declarar éxito tras un fallo intermedio.

### Limitaciones que permanecen

- La Terminal es una shell Bash completa para el usuario autenticado (decisión consciente, usuario sin privilegios elevados).
- `mks-api` no está bajo Git; su fuente se protege con respaldos de bloque.
- Las pruebas de navegador dependen de Brave en una estación Windows; el VPS no tiene navegador instalado.
- Red es informativa y no descubre equipos.
- No hay vista previa ni descarga de archivos, ni copia de seguridad del contenido de usuario.

## 2 de diciembre de 2026

### Bloques 49 a 54

| # | Tema | Resultado |
|---|---|---|
| 49 | Navegador grafico real (Brave + Xvfb + x11vnc + noVNC) | Proxy HTTP/WebSocket autenticado; 15/15 seguridad y 11/11 E2E |
| 50 | Foco del campo de login | Sin recuadro; se usa el subrayado del formulario |
| 51-53 | Fondos, tema global y Panel de control | Reglas V1 recuperadas, cobertura global del tema, 0 infracciones WCAG |
| 54 | Barra de tareas | Clic simple en el reloj, menu del area vacia y Mostrar escritorio; 21/21 E2E |

### Errores y aprendizajes

1. **Clave SSH equivocada.** La PPK recuperada de la sesion truncada perteneca a otro servidor
   (`Webserver Phoenix`). La identidad correcta estaba en la sesion PuTTY guardada
   `servermks phoenix`. Verificar siempre la identidad antes de diagnosticar.
2. **El panel V2 sustituyo a V1.** Al migrar el Panel de control a navegacion por secciones se
   reemplazo `assets/settings.css` en lugar de fusionarlo, y se perdieron las reglas de
   miniaturas de fondo, filas, iconos grandes, barra auto-ocultable y modo sin efectos.
   Al migrar hojas de estilo hay que fusionar y comparar con la copia anterior.
3. **Auditoria de contraste heuristica.** Clasificar "fondo claro/oscuro" daba falsos
   positivos. El ratio WCAG real (luminancia relativa) es la comprobacion fiable.
4. **Gradiente con fondo propio.** El boton de cierre es blanco sobre rojo: el auditor lo
   marco por usar el fondo del ancestro. Se debe usar el fondo propio del elemento.
5. **El reloj solo abria con clic derecho.** La barra parecia inerte porque el panel de
   calendario no respondia al clic simple, que es lo que espera el usuario.

### Bloques 55 a 57

| # | Tema | Resultado |
|---|---|---|
| 55 | Biblioteca de iconos reales | Indice del sistema en Rust + endpoint de bytes; 22/22 seguridad y 13/13 iconos en el menu |
| 56 | Bandeja del sistema | Panel rapido con datos reales, insignias y Mostrar escritorio; 23/23 E2E |
| 57 | Aplicaciones graficas | Lanzamiento en la sesion :99 y manejo desde el navegador; 19/19 y E2E con noVNC conectado |

### Errores y aprendizajes

1. **Puerto ocupado en las pruebas.** Una instancia de prueba anterior seguia
   escuchando en 18765 y el test midio la instancia vieja (404 en rutas nuevas).
   Cada prueba aislada debe usar un puerto exclusivo y comprobar que el proceso
   levantado es el que responde.
2. **tiny_http no tiene from_bytes.** La version instalada usa
   `Response::from_data`; compilar antes de reiniciar evita dejar el binario
   viejo en produccion.
3. **Procesos zombis.** Las apps graficas lanzadas deben guardarse como Popen y
   recogerse con wait() para que /proc/<pid> desaparezca al cerrarlas.
4. **Iconos simbolicos y con sufijo.** `display-im7.q16` no existe como nombre
   simple: el indice del sistema debe buscar por nombre de archivo real y no
   solo por el nombre de la entrada .desktop.

### Bloque 58

| # | Tema | Resultado |
|---|---|---|
| 58 | Iconos del escritorio y del paquete de tema | Compacto completo (21 iconos), paquete aplicado a iconos dinamicos y tamano funcional; 17/17 E2E |

### Errores y aprendizajes

1. **Las referencias por concatenacion se escapan de una busqueda literal.** El
   menu y el Explorador construyen la ruta del icono en tiempo de ejecucion, asi
   que un grep de `/icons/mks-aero/` no las detecta. Hay que revisar tambien los
   nombres usados en los datos (places, tipos de archivo).
2. **El paquete incompleto rompe al cambiar de tema.** MKS Compacto tenia 16
   iconos frente a 21 de Aero: faltaban los usados por defecto en Descargas,
   Imagenes, Musica, Videos y archivos comprimidos.
3. **Especificidad CSS.** El CSS del escritorio usa un selector con id, que gana
   a la regla del Panel de control; las preferencias de tamano necesitan la
   misma especificidad para aplicarse.
4. **Iconos generados despues.** Reescribir solo los img existentes deja el
   paquete a medias cuando el contenido se dibuja despues; un MutationObserver
   mantiene la coherencia sin tocar cada modulo.

### Bloques 61 a 64: aplicacion completa de la referencia Aero Glass

| # | Tema | Resultado |
|---|---|---|
| 61 | Pack de iconos | 210 SVG CC0 importados, mapa central, 40 tipos de archivo, controles de ventana reales |
| 62 | Usuarios y avatares | Selector de usuarios autorizados, avatares por cuenta y Terminal como el usuario elegido |
| 63 | Shell visual | Ventanas, barra, menu de inicio y menus contextuales con el cristal de la referencia |
| 64 | Apps de la referencia | Bloc de notas real, Calculadora y Abrir con, sobre el backend existente |

### Como quedo aplicada la referencia

| De la referencia | En MKS |
|---|---|
| 210 iconos SVG CC0 | `icons/aero-glass/` + `assets/icons.js` como mapa central |
| Ventana de cristal con desenfoque | `assets/shell.css` sobre las clases existentes de MKS |
| Barra con orbe, tareas, bandeja y mostrar escritorio | Barra de MKS con el diseno y las funciones de la referencia |
| Menu de inicio de dos columnas con busqueda | Menu de MKS con la misma estructura y las apps reales |
| Bloc de notas que guarda | Bloc de notas sobre la API real (`action=write`) |
| Calculadora | Calculadora operativa con teclado |
| Explorador con sistema virtual | Explorador real de MKS, con arrastre a la papelera |
| Login con usuario y avatar | Login de MKS con selector de usuarios autorizados por root |
| Apps de Ubuntu | Se lanzan en la sesion grafica virtual y se manejan en el navegador |

### Errores y aprendizajes

1. **Doble manejador del boton de mostrar escritorio.** El boton lo controlaban
   taskmenu.js y shell.js a la vez, y ambos ocultaban las ventanas: nunca se
   restauraban. Ahora hay una sola implementacion con alternancia.
2. **El boton de maximizar borraba el icono.** toggleMax escribia texto en el
   boton y eliminaba el `<img>` del pack; ahora intercambia el SVG.
3. **Apps dinamicas con identificador saneado.** La ventana se buscaba con un id
   distinto al real y el Bloc de notas se quedaba en "Cargando".
4. **Mapear dos veces los resultados de busqueda** dejaba el rotulo undefined.
