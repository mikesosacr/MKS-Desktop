# Contexto de continuidad — MKS Desktop
**Fecha de actualización:** 29 de noviembre de 2026 (actualizado tras integrar API real)
**Servidor:** `servermks` · usuario SSH `ubuntu`
**IP pública:** `129.153.217.162`
**URL actual del escritorio:** `http://129.153.217.162:8765/`

---

## 1. Objetivo principal

Construir **MKS Desktop**, un escritorio web ligero que funcione en el VPS y que, con el tiempo, pueda evolucionar hacia un entorno de escritorio Linux real.

Estrategia por etapas:
1. Mantener la interfaz inspirada en **Windows 7 Aero**. *(Hecho)*
2. Sustituir funciones ficticias por reales, empezando por Explorador y Monitor. *(Hecho en esta iteración)*
3. Conectar la interfaz web con una API local segura. *(Hecho: puente instalado)*
4. Incorporar más adelante operaciones autenticadas (crear, editar, borrar, ejecutar), con controles de seguridad. *(Pendiente)*
5. Escalar gradualmente, sin instalar de entrada un entorno gráfico Linux pesado.

**Regla esencial:** no afirmar que una función es real si todavía es una demostración. No reemplazar la interfaz existente ni cambiar su estética sin necesidad.

---

## 2. Estado actual: FUNCIONAL (verificado)

### Servicios

| Servicio | Estado | Función |
|---|---|---|
| `mks-desktop.service` | `active` | Puente web `mks_web.py`, escucha `0.0.0.0:8765` |
| `mks-api.service` | `active` | API Rust, escucha **solo** `127.0.0.1:8766` |

Verificado con `ss -lntp`:
```
0.0.0.0:8765    python3   (público, es la web)
127.0.0.1:8766   mks-api   (privado, nunca expuesto)
```

**Unidad del puente** (`/etc/systemd/system/mks-desktop.service.d/override.conf`):
```ini
[Unit]
After=mks-api.service
Wants=mks-api.service

[Service]
ExecStart=
ExecStart=/usr/bin/python3 /home/ubuntu/mks-desktop/mks_web.py
Environment=MKS_WEB_HOST=0.0.0.0
Environment=MKS_WEB_PORT=8765
```

### Endpoints verificados (todos HTTP 200)

| Ruta | Resultado |
|---|---|
| `/` | Página principal |
| `/api/health` | `{"service":"mks-api","status":"ok"}` |
| `/api/files?path=Escritorio` | Lista real de `mks-files/Escritorio` |
| `/api/files?path=Escritorio/Pruebas%20MKS` | Navegación anidada |
| `/api/system/memory` | `total_kb`, `available_kb` leídos de `/proc/meminfo` |
| `/api/system/disk` | `total_kb`, `used_kb`, `available_kb`, `use_percent`, `mount` (vía `df -k /`) |

Bloqueos verificados (HTTP 404): `/mks_web.py`, `/index.html.backup`, archivos ocultos y terminados en `.bak/.old/.orig/.tmp`.

---

## 3. Lo que se implementó en esta iteración

### Controles de ventana (VERIFICADOS en navegador real)
Probados con Playwright + Brave headless, todos correctos y sin errores JS:
- `━` **minimizar** → oculta la ventana y desactiva el botón de la barra de tareas.
- Botón de la barra de tareas → **restaura** la ventana minimizada.
- `□` **maximizar** → ocupa toda la pantalla; al pulsar de nuevo **restaura la geometría** anterior (posición y tamaño) y el glifo cambia a `❐`.
- `✕` **cerrar** → elimina la ventana **y** su botón de la barra de tareas.
- Doble clic en la barra de título alterna maximizar/restaurar.

### Corrección visual importante
`.explorer` usaba `position:absolute;inset:0` y **tapaba la barra de título**, ocultando los botones. Corregido con:
```css
.wcontent{position:relative;flex:1;min-height:0;overflow:auto;padding:20px;background:#fff}
.wcontent:has(>.explorer){padding:0}
```

### Explorador de archivos — ahora REAL
- Lista archivos y carpetas reales de `/home/ubuntu/mks-files`.
- **Atrás / Adelante / Subir** con historial de navegación real.
- **Búsqueda** en la carpeta actual (listener persistente, ya no `{once:true}`).
- Iconos por tipo (carpeta, imagen, audio, vídeo, comprimido, documento).
- Tamaño real de los archivos formateado (B/KB/MB/GB/TB).
- Estados de carga, vacío, sin coincidencias y de error con botón **Reintentar**.
- Panel lateral: Escritorio, Descargas, Documentos, Imágenes, Música, Vídeos → carpetas reales.
- **Disco local** → datos reales de `df` (total, usado, disponible, %).
- **Red** → mensaje honesto: no se ejecuta ningún escaneo.

### Monitor del sistema — ahora REAL
- Memoria total, disponible, en uso y porcentaje, desde `/proc/meminfo`.
- Barra de progreso con el porcentaje real.
- Se refresca cada 15 s mientras la ventana está visible.

### Ventana Equipo — ahora REAL
- Memoria total, disco disponible, estado de la API y puerto, con datos reales.

### Bienvenida
El checkbox **«No mostrar de nuevo»** solo aparece marcado si `mksNeverShowWelcome === "1"`. La ventana se sigue ocultando con `mksWelcomeSeen === "1"`.

---

## 4. API Rust: navegación anidada segura

Archivo: `/home/ubuntu/mks-api/src/main.rs`

Antes solo se aceptaba **una** carpeta de primer nivel. Ahora se permite descender dentro de una biblioteca aprobada, con estas garantías:

- El primer componente debe ser una de: `Escritorio`, `Documentos`, `Descargas`, `Imágenes`, `Música`, `Vídeos`.
- Todos los componentes siguientes deben ser `Component::Normal` (se rechazan `..`, `.`, rutas absolutas y components de Windows).
- `fs::canonicalize()` comprueba además que la ruta resuelta **siga dentro de `ROOT`**.
- En cada entrada listada se vuelve a canonicalizar y descartar si se sale de la raíz.

Verificado:
```
/api/files?path=Escritorio/Pruebas%20MKS/Subcarpeta  → 200  {"files":[{"name":"Notas.txt","size":25}]}
/api/files?path=Escritorio/%2E%2E/%2E%2E/etc         → 400  {"error":"Ruta no permitida"}
/api/files?path=etc                                  → 400  {"error":"Ruta no permitida"}
```

---

## 5. Datos de prueba creados (borrables)

Para poder comprobar la navegación se crearon archivos reales en `mks-files`:

```
Escritorio/Pruebas MKS/Léame.txt
Escritorio/Pruebas MKS/Subcarpeta/Notas.txt
Descargas/Reporte de prueba.txt
```

Son archivos de texto normales. **Se pueden borrar sin romper nada**; el Explorador simplemente mostrará la carpeta vacía.

---

## 6. Respaldos

Cada modificación de `index.html`, `mks_web.py` o `main.rs` se respaldó antes de tocarlo:

```
/home/ubuntu/mks-backups/<AAAAMMDD-HHMMSS>/   → index.html, mks_web.py, main.rs, override.conf
```

Los respaldos antiguos que estaban dentro del directorio web (`index.html.backup-*`) se movieron a `mks-backups/` para que no se sirvan por HTTP.

---

## 7. Cómo verificar (comandos PuTTY)

```bash
# Estado de los servicios
systemctl is-active mks-desktop.service mks-api.service

# Puertos: 8765 público, 8766 privado
ss -lntp | grep -E '8765|8766'

# Endpoints
curl -s http://127.0.0.1:8765/api/health
curl -s 'http://127.0.0.1:8765/api/files?path=Escritorio'
curl -s http://127.0.0.1:8765/api/system/memory
curl -s http://127.0.0.1:8765/api/system/disk

# Reiniciar tras editar
sudo systemctl restart mks-desktop.service
```

**Nunca incluir `exit 1` en comandos para PuTTY**: cierra la terminal y frustra al usuario. Evitar `set -e`.

---

## 8. Reglas de estilo de trabajo

- Responder en español, tono directo, práctico y respetuoso.
- Instrucciones listas para copiar y pegar en PuTTY.
- Sin vueltas ni diagnósticos innecesarios; no repetir preguntas ya respondidas.
- Si se pide una corrección visual o funcional: corregir sobre el código actual y **comprobarla**.
- Antes de cambiar archivos: revisar y respaldar.
- Después de modificar `index.html` o lo que sirve el servicio: reiniciar `mks-desktop.service` y verificar estado + HTTP.
- Verificar en navegador real, no asumir que algo funciona porque el código lo dice.
- No mezclar este proyecto con AlToque ni SoftAppStore.

---

## 9. Próximos pasos, en orden

1. **Limpieza opcional:** borrar los datos de prueba de `mks-files` (sección 5) cuando ya no sirvan.
2. **Terminal real:** hoy es una vista de demostración. Siguiente paso natural: ejecutar comandos de **solo lectura** (por ejemplo `ls`, `df`, `free`) a través de la API, con lista blanca de comandos y sanitización estricta. Nada de escritura ni shell libre.
3. **Propiedades del sistema:** crear una vista real de CPU/carga/tiempo de actividad con `/proc/stat` y `/proc/loadavg`.
4. **Gestión de archivos:** antes de permitir crear/borrar, designing autenticación (token de sesión) y autorización por carpeta.
5. **Escritorio real:** los accesos directos del escritorio (`data-open`) ya abren ventanas reales; falta que el fondo del escritorio refleje algo del sistema (por ejemplo, los accesos directos de la carpeta Escritorio).
6. **Preferencias appearance:** permitir elegir entre los fondos Aero disponibles.
7. Tras cada bloque verificado, actualizar este documento. Commit/push solo si el usuario lo pide expresamente; no hacer commits WIP.

---

## 10. Principios de seguridad

- **No** exponer `127.0.0.1:8766` a Internet. *(Cumplido: está enlazado solo a loopback.)*
- **No** habilitar ejecución de comandos desde el navegador todavía.
- **No** permitir traversal de directorios. *(Cumplido y verificado.)*
- **No** servir respaldos, `.py` ni archivos ocultos por HTTP. *(Cumplido.)*
- No servir secretos desde el directorio estático.
- No convertir la interfaz en una falsa promesa de escritorio Linux real: solo funciones verificables.
