---
title: "MKS Desktop — Manual del usuario y del desarrollador"
lang: es
---

# 1. Qué es MKS Desktop

MKS Desktop es un escritorio web estilo Aero Glass que corre 100 % en el navegador: ventanas, barra de tareas, menú de inicio, bandeja del sistema y aplicaciones reales que trabajan sobre un **sistema de archivos virtual** guardado en el propio navegador (IndexedDB). No necesita servidor, base de datos ni compilación.

Este paquete **fusiona** los dos paquetes anteriores: el escritorio con ventanas (`aero-desktop`) y el pack de 210 iconos con el menú de inicio de muestra (`aero-glass-icons`). El menú de inicio de muestra original se conserva en `extras/start-menu.html`; el escritorio ya incluye una versión integrada y conectada a todas las apps.

## Aplicaciones incluidas

| App | Qué hace |
|---|---|
| **Explorador** | Navega, crea, renombra, copia, mueve y elimina archivos; papelera con restaurar; búsqueda; arrastrar y soltar; importar desde tu computadora. |
| **MKS Browser** | Navegador con pestañas, menús, marcadores, historial, zoom, buscador y páginas internas `mks://`. |
| **Bloc de notas** | Editor de texto completo: abrir/guardar, buscar y reemplazar, ir a línea, fuente, zoom, imprimir. |
| **Calculadora** | Estándar y científica, memoria, historial y teclado. |
| **Paint** | Lápiz, pincel, aerosol, borrador, líneas, formas, relleno, texto, cuentagotas, deshacer/rehacer, filtros, guardar PNG/JPG. |
| **Reproductor multimedia** | Audio y video, lista de reproducción, streams por URL, listas `.m3u`, aleatorio y repetir. |
| **Visor de imágenes** | Zoom, giro, volteo, presentación, fondo de escritorio. |
| **Terminal** | Más de 30 comandos sobre el sistema de archivos virtual. |
| **Administrador de tareas** | Ventanas abiertas, rendimiento y uso de almacenamiento. |
| **Reloj y calendario** | Calendario con eventos, alarmas, cronómetro, temporizador, reloj mundial. |
| **Panel de control** | Fondo, color y transparencia de ventanas, usuario, volumen, almacenamiento, restablecer. |
| **Ayuda** | Este manual. |
| **Tareas** | Lista de pendientes; es el ejemplo que se construye paso a paso en el capítulo 4. |

# 2. Instalación y despliegue

## En tu computadora

Abre `index.html` con doble clic (Chrome, Edge o Firefox) **o** sirve la carpeta:

```bash
cd mks-desktop
python3 -m http.server 8080      # y abre http://localhost:8080
```

## En tu VPS (nginx)

Copia toda la carpeta con FileZilla y sírvela como sitio estático:

```nginx
server {
    listen 80;
    server_name escritorio.midominio.com;
    root /var/www/mks-desktop;
    index index.html;
    location / { try_files $uri $uri/ =404; }
}
```

Recomendaciones:

- Usa **HTTPS** (por ejemplo con certbot). Algunas funciones del navegador, como el portapapeles, solo funcionan en HTTPS o `localhost`.
- Los archivos de cada persona viven en **su** navegador, no en el servidor. Dos navegadores distintos tienen escritorios distintos.

# 3. Estructura de carpetas

```
mks-desktop/
├── index.html            Página única: carga el CSS y los scripts en orden
├── os/
│   ├── kernel.js         Núcleo: utilidades, ajustes, archivos, diálogos, menús, ventanas, registro de apps
│   ├── shell.js          Escritorio, menú de inicio, bandeja, energía y arranque (se carga al final)
│   ├── icons.js          Mapa nombre → ruta del icono
│   ├── desktop.css       Estilo Aero: ventanas, barra, menús, diálogos
│   └── apps.css          Estilos propios de cada app (con prefijo por app)
├── apps/                 Una app por archivo
│   ├── explorer.js  notepad.js  browser.js  calc.js  paint.js  media.js
│   ├── imageviewer.js  terminal.js  taskmgr.js  clock.js  settings.js  help.js
│   ├── tareas.js         Ejemplo explicado en el capítulo 4
│   └── _plantilla.js     Plantilla vacía para crear apps (no se carga)
├── manual/               Este manual (MANUAL.md y manual.html)
├── svg/  sprite.svg  icons.json  aero-icons.css  preview.html   Pack de 210 iconos
└── extras/start-menu.html   Menú de inicio de muestra del paquete original
```

## Orden de carga (importante)

`index.html` carga los scripts en este orden y **no debe cambiarse**:

1. `os/icons.js` — define `window.ICONS`.
2. `os/kernel.js` — define el objeto global **`MKS`** con toda la API.
3. `apps/*.js` — cada app se **registra** con `MKS.app({...})`. No abren nada al cargarse.
4. `os/shell.js` — dibuja el escritorio y el menú de inicio usando las apps ya registradas, carga el sistema de archivos y arranca.

# 4. Cómo están creadas las aplicaciones y cómo construir más

Una aplicación es **un archivo JavaScript** que hace dos cosas: define una función `open()` que crea una ventana y dibuja su interfaz, y la registra con `MKS.app()`. No hay frameworks: se usa DOM normal.

## 4.1 Anatomía de una app

Abre `apps/tareas.js`: es una app completa de menos de 50 líneas. Sus partes:

```js
(function () {                                   // IIFE: nada se filtra al ámbito global
  const { $, H, esc } = MKS;                     // atajos de utilidades del kernel

  function open(arg) {                           // 1) se ejecuta al iniciar la app
    const w = MKS.win({ title: 'Tareas', icon: 'ok', w: 380, h: 440 });
    w.bd.innerHTML = '...';                      // 2) interfaz dentro de w.bd (el área de contenido)
    // 3) eventos, 4) datos, 5) menús: w.menu([...])
    return w;                                    // 6) siempre devolver la ventana
  }

  MKS.app({ id: 'tareas', name: 'Tareas', icon: 'ok', open });   // 7) registrar
})();
```

Para que exista, añade una línea en `index.html`, **antes** de `os/shell.js`:

```html
<script src="apps/tareas.js"></script>
```

Eso es todo: la app aparece en *Inicio ▸ Todos los programas*, en la búsqueda del menú de inicio y puede lanzarse con `MKS.launch('tareas')`.

## 4.2 Opciones de `MKS.app({...})`

| Campo | Tipo | Significado |
|---|---|---|
| `id` | texto | Identificador único, sin espacios. Se usa en `MKS.launch(id)` y en la terminal (`run id`). |
| `name` | texto | Nombre visible en menús y escritorio. |
| `icon` | texto o función | Nombre de icono de `os/icons.js` (p. ej. `'notepad'`). Si es función, se evalúa cada vez (la Papelera cambia de icono si hay contenido). |
| `open(arg)` | función | Crea y devuelve la ventana. `arg` es lo que pasó quien la lanzó. |
| `pin` | número | `1..n`: aparece fija en la columna izquierda del menú de inicio, en ese orden. |
| `desktop` | número | `1..n`: icono en el escritorio, en ese orden. |
| `single` | booleano | Una sola ventana: si ya está abierta, se enfoca y se llama a `w.onarg(arg)`. |
| `ext` | lista | Extensiones que abre por defecto (p. ej. `['txt','md']`). Al hacer doble clic en un archivo, se usa la primera app que declare esa extensión. |
| `file` | booleano | Aparece en «Abrir con…» (la app sabe abrir archivos: `arg.path`). |
| `hidden` | booleano | No aparece en menús (útil para apps auxiliares). |
| `cat` | texto | Categoría informativa. |

## 4.3 Cómo se lanza una app

```js
MKS.launch('notepad');                                   // sin argumentos
MKS.launch('notepad', { path: '/Documentos/a.txt' });    // abrir un archivo
MKS.launch('explorer', '/Imágenes');                     // el Explorador acepta una ruta
MKS.open('/Documentos/foto.png');                        // elige la app según la extensión
MKS.openWith('/Documentos/a.txt');                       // diálogo «Abrir con…»
```

## 4.4 Ventanas: `MKS.win(opciones)`

```js
const w = MKS.win({
  title: 'Título', icon: 'notepad',   // texto y nombre de icono
  w: 600, h: 400,                      // tamaño inicial
  x: 80, y: 40,                        // posición (opcional; por defecto en cascada)
  fixed: false,                        // true = no se puede redimensionar ni maximizar con doble clic
  beforeClose: async () => true,       // devuelve false para impedir el cierre (p. ej. cambios sin guardar)
  onclose: () => {}                    // limpieza al cerrar
});
```

La ventana devuelta tiene:

| Miembro | Uso |
|---|---|
| `w.bd` | Contenedor de contenido (div con `overflow:auto`, `display:flex` en columna). |
| `w.title(texto)` | Cambia el título (ventana y barra de tareas). Sin argumento devuelve el actual. |
| `w.menu(defs)` | Crea la barra de menús (ver 4.5). |
| `w.status(a, b, c)` | Muestra la barra de estado con una celda por argumento. |
| `w.keys({ 'ctrl+s': fn })` | Atajos de teclado de la ventana. Formato: modificadores en este orden `ctrl+alt+shift+tecla`, tecla en minúscula (`'f5'`, `'arrowleft'`, `' '` para espacio). |
| `w.focus() / minimize() / toggleMax()` | Controlan la ventana. |
| `w.close(force)` | Cierra (respeta `beforeClose` salvo `force=true`). |
| `w.el` | Elemento DOM raíz de la ventana. |
| `w.onarg` | (si `single:true`) función llamada con el nuevo `arg` cuando alguien vuelve a lanzar la app. |

**Cierre con limpieza.** Si tu app registra listeners globales (`MKS.on`, `setInterval`, `addEventListener` en `window`), envuelve `w.close` para quitarlos:

```js
const oc = w.close;
w.close = async f => { const r = await oc(f); if (r) { clearInterval(timer); MKS.off('fs', miListener) } return r };
```

## 4.5 Menús

Una barra de menús es una lista de `[nombre, elementos]`. Cada elemento es `[etiqueta, atajo, función, opciones]` o `'-'` (separador). El atajo es **solo texto informativo**; el atajo real se define con `w.keys`.

```js
w.menu([
  ['Archivo', [
    ['Nuevo', 'Alt+N', nuevo],
    ['Guardar', 'Ctrl+S', guardar, () => ({ off: !hayCambios })],   // opciones como función: se evalúan al abrir el menú
    '-',
    ['Salir', '', () => w.close()]
  ]],
  ['Ver', [['Ajuste de línea', '', alternar, () => ({ check: ajuste })]]]   // check: marca ✔
]);
```

Si el segundo valor de un menú es una **función**, se evalúa cada vez que se abre (así puedes listar el historial reciente, como hace MKS Browser). Opciones disponibles: `off: true` (deshabilitado), `check: true` (con marca).

Menú contextual (clic derecho): `MKS.ctx(evento, [['Etiqueta', fn, {off:false,check:false}], '-', ...])`.

## 4.6 Diálogos

Todos devuelven promesas (usa `await`):

```js
await MKS.alert('Mensaje');
if (await MKS.confirm('¿Seguro?')) { ... }
const nombre = await MKS.prompt('Nombre:', 'valor por defecto');   // texto o null si se cancela
const r = await MKS.dlg({ title:'Guardar', icon:'warning', msg:'¿Guardar cambios?', buttons:['Guardar','No guardar','Cancelar'] });  // r.i = índice pulsado, r.v = texto del input si input:'...'
const ruta = await MKS.pick({ mode:'open', exts:['png','jpg'], dir:'/Imágenes' });   // selector de archivos; mode:'save' para «Guardar como»
MKS.toast('Mensaje breve en una esquina');
const m = MKS.modal({ title:'Mi diálogo', w:400 });   // diálogo propio: m.body, m.foot (botones), m.close(valor), m.p (promesa)
```

## 4.7 Sistema de archivos virtual: `MKS.fs`

Las rutas son absolutas con `/`. Carpetas del sistema: `/Escritorio /Documentos /Imágenes /Música /Videos /Descargas /Papelera`.

| Función | Descripción |
|---|---|
| `fs.exists(p)`, `fs.isDir(p)` | Comprobaciones. |
| `fs.list(p)` | Nombres dentro de una carpeta (carpetas primero). |
| `await fs.text(p)` | Lee un archivo como texto. |
| `fs.read(p)` | Contenido crudo: `string` o `Blob`. |
| `fs.url(p)` | URL temporal (`blob:`) para usar en `<img>`, `<audio>`, `<iframe>`. |
| `fs.write(p, datos, mime?)` | Crea o sobrescribe (la carpeta debe existir). Acepta texto o `Blob`. |
| `fs.create(dir, nombre, datos, mime?)` | Crea con nombre único («a (2).txt») y devuelve la ruta. |
| `fs.mkdir(dir, nombre)` | Crea carpeta (nombre único) y devuelve la ruta. |
| `fs.rename(p, nuevoNombre)` | Devuelve la nueva ruta o `false`. |
| `fs.trash(p)` / `fs.restore(p)` / `fs.empty()` | Papelera. `trash` dentro de `/Papelera` elimina de forma definitiva. |
| `fs.copy(p, dirDestino)` / `fs.move(p, dirDestino)` | Devuelven la nueva ruta o `false`. |
| `fs.get(p)` | Nodo crudo (`{k:'f'|'d', d, t, m}`); `fs.size(nodo)`. |
| `fs.join`, `fs.dir`, `fs.base`, `fs.ext` | Utilidades de rutas. |

Cada cambio emite el evento `fs`: `MKS.on('fs', () => redibujar())`. Se guarda solo (debounce de 250 ms) en IndexedDB.

```js
// Guardar un JSON en Documentos y abrirlo en el Bloc de notas
const ruta = MKS.fs.create('/Documentos', 'datos.json', JSON.stringify({ a: 1 }, null, 2));
MKS.launch('notepad', { path: ruta });
```

## 4.8 Datos pequeños, ajustes y eventos

```js
MKS.data.set('miapp.config', { tema: 'oscuro' });      // JSON en localStorage con prefijo «mks.»
const cfg = MKS.data.get('miapp.config', { tema: 'claro' });

MKS.set.user                      // ajustes del sistema: user, wall, wallPath, hue, glass, h24, vol
MKS.setSet('vol', 0.5);           // cambiar un ajuste (se guarda y emite 'settings')

MKS.on('fs', fn);  MKS.on('settings', k => ...);  MKS.on('focus', w => ...);  MKS.on('win-close', w => ...);  MKS.on('boot', fn);
MKS.off('fs', fn);  MKS.emit('mievento', datos);
```

Usa `MKS.data` para configuración pequeña y `MKS.fs` para datos grandes o binarios (imágenes, audio).

## 4.9 Estilo: clases CSS listas para usar

Todas las apps se ven coherentes usando estas clases (definidas en `os/desktop.css`):

| Clase | Uso |
|---|---|
| `.tbar` | Barra de herramientas con fondo claro (admite `input`, `select`, `button`). |
| `.btn` / `button` dentro de `.tbar` | Botón con degradado Aero. `.on` lo marca activo. |
| `.ex` + `.side` + `.files` | Disposición panel lateral + contenido. |
| `.pl` y `.pi` | Lista seleccionable (`.pi.sel`). |
| `.cev` | Fila con borde (tarjeta pequeña). |
| `.empty` | Texto gris centrado para estados vacíos. |
| `[hidden]` | Oculta cualquier elemento. |

Los estilos propios de tu app van en `os/apps.css` (o en un `<style>` que insertes desde tu JS) con un **prefijo único** para no chocar (por ejemplo `.tareas-…`). Los colores de ventana usan las variables `--win` y `--gl`, así que respetan el color y la transparencia elegidos en el Panel de control.

## 4.10 Iconos

Hay 210 iconos. El nombre es el de `icons.json` (`notepad`, `folder-music`, `file-pdf`, `wifi`, …). Para ver todos con búsqueda abre `preview.html`. En JS: `MKS.icon('notepad', 20)` devuelve un `<img>` listo para insertar con `innerHTML`.

## 4.11 Receta: crear una app nueva en 5 minutos

1. Copia `apps/_plantilla.js` a `apps/miapp.js`.
2. Cambia `id`, `name`, `icon` y rellena `open()`.
3. Añade `<script src="apps/miapp.js"></script>` en `index.html`, antes de `os/shell.js`.
4. Recarga. Aparece en *Todos los programas*. Ponle `pin: 10` para fijarla en el menú de inicio o `desktop: 13` para tener icono en el escritorio.
5. Si abre archivos, añade `file: true` y `ext: ['xyz']` y lee `arg.path` en `open()`.

Ejemplo de una app que abre archivos `.md` y muestra su texto:

```js
MKS.app({
  id: 'vermd', name: 'Visor de texto', icon: 'file-markdown', file: true, ext: ['md'],
  async open(arg) {
    const w = MKS.win({ title: 'Visor de texto', icon: 'file-markdown' });
    const pre = MKS.H('pre', '', w.bd); pre.style.cssText = 'margin:0;padding:12px;white-space:pre-wrap;user-select:text';
    pre.textContent = arg?.path ? await MKS.fs.text(arg.path) : 'Abre un archivo .md desde el Explorador.';
    return w;
  }
});
```

# 5. Guía de uso de cada aplicación

## 5.1 Escritorio y menú de inicio

- **Clic derecho en el escritorio:** nueva carpeta, nuevo documento, importar archivos desde tu computadora, pegar, personalizar, abrir Terminal.
- **Arrastra archivos desde tu computadora** al escritorio, al Explorador o al Bloc de notas para importarlos.
- Los archivos de `/Escritorio` aparecen como iconos. `F2` renombra, `Supr` elimina, `Enter` abre.
- **Menú de inicio:** columna izquierda con programas fijados y *Todos los programas*; columna derecha con carpetas y herramientas. El buscador encuentra **programas y archivos** de todo el sistema. El botón de apagado tiene suspender, reiniciar, bloquear y cerrar sesión (cierra todas las ventanas).
- **Ventanas:** arrastra la barra de título; doble clic maximiza; arrastra a un borde lateral para ocupar media pantalla o al borde superior para maximizar; clic derecho en el botón de la barra de tareas para restaurar/minimizar/cerrar. El botón del extremo derecho de la barra muestra el escritorio.
- **Bandeja:** estado de conexión, volumen general (deslizador), batería (si el navegador la expone), notificaciones recientes y reloj (clic abre el calendario).

## 5.2 Explorador

Barra de direcciones editable (`/Documentos/Proyectos` o `Equipo ▸ Documentos`), atrás/adelante/subir, búsqueda recursiva en la carpeta actual, vista de iconos (con miniaturas de imágenes) o lista con detalles. Selección múltiple con `Ctrl`/`Mayús`. Cortar/copiar/pegar, arrastrar y soltar entre carpetas, propiedades, descargar a tu computadora. En la **Papelera**: restaurar y vaciar.

Atajos: `Ctrl+C/X/V`, `Ctrl+A`, `F2`, `Supr`, `F5`, `Enter`, `Retroceso` (subir), `Alt+←/→`, `Ctrl+Mayús+N` (nueva carpeta).

## 5.3 Bloc de notas

- **Archivo:** Nuevo (`Alt+N`), Abrir (`Ctrl+O`), Abrir desde mi equipo, Guardar (`Ctrl+S`), Guardar como (`Ctrl+Mayús+S`), Descargar a mi equipo, Imprimir (`Ctrl+P`).
- **Edición:** deshacer/rehacer, cortar/copiar/pegar, **Buscar** (`Ctrl+F`), siguiente (`F3`) / anterior (`Mayús+F3`), **Reemplazar** (`Ctrl+H`) con *Reemplazar todo* y distinción de mayúsculas, **Ir a la línea** (`Ctrl+G`), seleccionar todo, hora y fecha (`F5`).
- **Formato:** ajuste de línea, fuente y tamaño (se recuerdan), convertir a mayúsculas/minúsculas, ordenar líneas.
- **Ver:** zoom (`Ctrl+Rueda`), barra de estado con línea, columna, caracteres y líneas.
- Pregunta si quieres guardar antes de cerrar o abrir otro documento. El título muestra `*` cuando hay cambios. La tecla `Tab` inserta tabulación.

## 5.4 MKS Browser

**Pestañas:** nueva `Alt+T`, cerrar `Alt+W`, reabrir `Alt+Mayús+T`, clic central cierra, clic derecho (duplicar, cerrar las demás).
**Navegación:** atrás/adelante (`Alt+←/→`), recargar (`F5`), inicio (`Alt+Inicio`), barra de direcciones (`Ctrl+L`) con sugerencias de marcadores e historial. Lo que escribes puede ser una URL, una ruta del sistema (`/Documentos/pagina.html`), `mks://…` o un término de búsqueda.
**Marcadores:** estrella o `Ctrl+D`, barra de marcadores, administrador (`mks://bookmarks`) con renombrar, quitar, exportar e importar JSON.
**Historial:** menú Historial, `Ctrl+H` o `mks://history`, con búsqueda y borrado.
**Ver:** zoom por pestaña (30–300 %), pantalla completa (`F11`), mostrar/ocultar marcadores, código fuente.
**Archivo:** abrir archivos del sistema virtual (HTML, imágenes, PDF, audio, video, texto) o de tu computadora, guardar página, imprimir.
**Herramientas:** duplicar pestaña, abrir en el navegador real (↗), páginas locales de confianza, configuración (`mks://settings`: buscador, página de inicio, proxy).

### Páginas HTML locales

Un archivo `.html` del sistema virtual se muestra con sus imágenes, scripts y hojas de estilo relativas resueltas contra el sistema de archivos (`<img src="logo.png">` funciona si `logo.png` está en la misma carpeta). Por seguridad corren en un *sandbox* sin acceso al escritorio; si tu propia página necesita `localStorage` o acceso completo, activa **Herramientas ▸ Páginas locales de confianza** (solo con páginas tuyas).

### Límites que debes conocer (por diseño del navegador web)

Los sitios web externos se muestran dentro de un `<iframe>`. Es una restricción de los navegadores, no de MKS:

- Muchos sitios (Google, YouTube, redes sociales, bancos) **prohíben** mostrarse dentro de un marco (cabeceras `X-Frame-Options` / `frame-ancestors`). Verás una página en blanco o un error. Usa el botón **↗** para abrirlos en una pestaña real.
- Por eso el buscador predeterminado es **Wikipedia**; Google, DuckDuckGo y Bing se abren automáticamente en una pestaña real.
- No se puede leer el título, el historial interno ni el código fuente de una página de otro sitio. Los botones atrás/adelante siguen los enlaces que abres desde MKS Browser.
- **Imprimir** y **Buscar en la página** solo funcionan en páginas internas y en páginas locales de confianza; en sitios externos usa el navegador real (`Ctrl+P` / `Ctrl+F`).
- Si abres MKS Desktop por **HTTPS**, los sitios `http://` no pueden mostrarse (se intenta automáticamente `https://`).

### Proxy propio (opcional)

Si tienes en tu VPS un proxy que reescribe las cabeceras de marco, indica su prefijo en `mks://settings`, por ejemplo `https://mi-vps.com/proxy?url=`. MKS Browser le agregará la dirección codificada con `encodeURIComponent`. Un proxy abierto en Internet es un riesgo de seguridad: protégelo con autenticación y limítalo a tu uso.

### Añadir una página interna `mks://`

En `apps/browser.js`, dentro del objeto `PAGES`, agrega una función que devuelva HTML (usa `shell(titulo, cuerpo, js)`):

```js
PAGES.hola = () => shell('Hola', '<h1>Hola</h1><a data-u="mks://home">Inicio</a>');
```

Y añade su nombre al mapa de títulos de `render()`. Dentro de la página, un elemento con `data-u="dirección"` navega al hacer clic y `post('comando', arg)` envía mensajes al navegador (ver `cmd()`).

## 5.5 Calculadora

Modo **Estándar** y **Científica** (menú Ver): `sin cos tan asin acos atan log ln √ abs exp`, `π`, `e`, `^`, `!`, `mod`, `%`, paréntesis, grados/radianes (botón DEG/RAD), memoria `MC MR M+ M- MS` e historial persistente. Funciona con el teclado (números, `+ - * /`, `Enter`, `Retroceso`, `Esc`). La evaluación usa un analizador propio: **no ejecuta código**. Desde cualquier app puedes usar `MKS.calcEval('2*(3+4)')`.

## 5.6 Paint

Herramientas: lápiz, pincel suave, aerosol, borrador, línea, rectángulo, elipse (con opción *Rellenar formas*), relleno, cuentagotas, texto. Clic izquierdo usa el color principal y clic derecho el de fondo. Paleta de 20 colores y selectores libres. Deshacer/rehacer (`Ctrl+Z/Y`, 30 pasos). Menú **Imagen:** rotar, voltear, invertir colores, escala de grises, sepia, tamaño del lienzo. **Archivo:** nuevo con tamaño, abrir imagen (sistema o computadora), guardar PNG/JPG en el sistema, descargar PNG, establecer como fondo. Zoom con `Ctrl+Rueda`.

## 5.7 Reproductor multimedia

Una sola ventana. Añade archivos del sistema, carpetas completas, archivos de tu computadora o **URLs de streams** (por ejemplo una emisora de radio por Internet). Controles de anterior/reproducir/detener/siguiente, barra de progreso, volumen, velocidad (0,5×–2×), aleatorio y repetir (lista/pista). Guarda y abre listas `.m3u`. Atajos: `Espacio`, `←`/`→` (±10 s). Doble clic en el video: pantalla completa. Los códecs son los de tu navegador.

## 5.8 Visor de imágenes

Abre una imagen y navega por las demás de su carpeta con `←`/`→`. Zoom con rueda o `+`/`-`, arrastrar para mover, doble clic para ajustar, girar, voltear, presentación automática (`F5`), pantalla completa, abrir en Paint, establecer como fondo, eliminar.

## 5.9 Terminal

Comandos: `help man ls cd pwd cat echo mkdir touch rm mv cp tree wc head tail grep find df open apps run ps kill calc date whoami uname uptime history neofetch curl clear exit`.

- `~` equivale a `/Documentos`. Historial con ↑/↓, autocompletado con `Tab`, limpiar con `Ctrl+L`.
- Redirección: `echo hola > archivo.txt` y `echo mas >> archivo.txt`.
- `rm` envía a la papelera (`-r` para carpetas). `open ruta` abre con la app asociada; `run paint` inicia una app por su id (`apps` las lista).
- `curl url` solo funciona con sitios que permiten CORS.

## 5.10 Administrador de tareas

Pestaña *Aplicaciones*: ventanas abiertas con estado y antigüedad, **Cambiar a**, **Finalizar tarea**, **Nueva tarea**. *Rendimiento:* fotogramas por segundo, memoria de JavaScript (si el navegador la expone), núcleos, conexión y almacenamiento del navegador. *Almacenamiento:* uso por carpeta del sistema virtual.

## 5.11 Reloj y calendario

Calendario con eventos por día, **alarmas** (una vez o por días de la semana), cronómetro con vueltas, temporizador y reloj mundial. Las alarmas y el temporizador siguen funcionando **aunque cierres la ventana**, mientras la página esté abierta. Los sonidos usan el volumen general.

## 5.12 Panel de control

Fondo (cuatro degradados, imagen subida desde tu computadora o elegida del sistema), color de ventanas, transparencia, nombre de usuario, reloj de 24 horas, volumen general, almacenamiento (incluye pedir almacenamiento persistente) y **Restablecer MKS Desktop**.

# 6. Datos, copias de seguridad y privacidad

- Los archivos se guardan en **IndexedDB** del navegador (base `mks-os`); ajustes y datos de apps en **localStorage** con prefijo `mks.`.
- Nada se envía a ningún servidor. Borrar los datos del sitio en el navegador borra el escritorio.
- Para proteger tu trabajo: usa **Descargar a mi equipo** (Explorador, Bloc de notas, Paint) y *Exportar marcadores*. En el Panel de control puedes pedir **almacenamiento persistente** para que el navegador no lo limpie por falta de espacio.
- Si ves el aviso *«este navegador no permite guardar archivos»*, estás en modo privado o con IndexedDB bloqueado: los cambios se perderán al cerrar.
- La instalación anterior guardaba archivos en `localStorage.fs1`; se migran automáticamente la primera vez.

# 7. Solución de problemas

| Síntoma | Causa y solución |
|---|---|
| Pantalla en blanco al abrir `index.html` | Abre la consola (F12). Si un `<script>` no carga, revisa que existan `os/` y `apps/` junto a `index.html`. |
| Un atajo no responde | El foco debe estar dentro de la ventana (haz clic en ella). Los atajos reservados por el navegador (`Ctrl+T`, `Ctrl+W`, `Ctrl+N`) no se pueden interceptar: por eso MKS Browser usa `Alt+T`, `Alt+W` y el Bloc de notas usa `Alt+N`. |
| Una web sale en blanco en MKS Browser | El sitio no permite mostrarse en un marco. Usa ↗ o un proxy propio (capítulo 5.4). |
| «El navegador bloqueó el portapapeles» | El portapapeles requiere HTTPS o `localhost`, y permiso del usuario. Usa `Ctrl+V` directamente. |
| El reproductor no reproduce un archivo | Formato no soportado por tu navegador (prueba MP3, MP4/H.264, WebM, OGG). |
| Mi app no aparece | Revisa que su `<script>` esté en `index.html` **antes** de `os/shell.js` y que `open()` devuelva la ventana. |
| Quiero empezar de cero | Panel de control ▸ Sistema ▸ *Restablecer MKS Desktop*. |

# 8. Referencia rápida de la API

```text
MKS.app({id,name,icon,open,pin,desktop,single,ext,file,hidden,cat})   registrar app
MKS.launch(id, arg)   MKS.open(ruta)   MKS.openWith(ruta)             lanzar / abrir archivos
MKS.win({title,icon,w,h,x,y,fixed,beforeClose,onclose})                crear ventana
  w.bd  w.el  w.title()  w.menu()  w.status()  w.keys()  w.focus()  w.minimize()  w.toggleMax()  w.close()
MKS.alert  MKS.confirm  MKS.prompt  MKS.dlg  MKS.pick  MKS.modal  MKS.toast
MKS.ctx(evento, items)   MKS.menubar(contenedor, defs)
MKS.fs.*        exists isDir list text read url write create mkdir rename trash restore empty copy move get size join dir base ext
MKS.data.get/set   MKS.set   MKS.setSet(k,v)
MKS.on / off / emit   eventos: fs, settings, focus, win-close, resize, notify, boot
MKS.download(nombre, datos, mime)   MKS.pickReal(accept, multiple)   MKS.importFiles(files, dir)
MKS.fmtSize  MKS.fmtDate  MKS.kind(nombre)  MKS.icon(nombre, px)  MKS.calcEval(expr)
```

Licencia de los iconos: CC0 / dominio público (ver `ICONS-README.md`).
