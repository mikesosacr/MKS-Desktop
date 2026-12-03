# Aero Glass Icons

210 iconos SVG vectoriales con estética de cristal (brillo superior, degradados de dos tonos, sombra suave).
Dibujo 100% original: sin logos, marcas ni formas propietarias de ningún sistema operativo.

## Estructura
- `svg/<categoria>/<nombre>.svg`  Iconos individuales (viewBox 64x64; controles de ventana 48x24)
- `sprite.svg`  Todos los iconos como `<symbol id="nombre">`
- `aero-icons.css`  Clases `.aero .aero-nombre` (background-image)
- `icons.json`  Manifiesto (nombre, categoría, ruta) para generar menús o buscadores
- `preview.html`  Galería con búsqueda y modo claro/oscuro
- `start-menu.html`  Menú de inicio funcional (usa los iconos; emite eventos `start-launch` y `start-action` para integrarlo a tu escritorio)

## Uso
```html
<img src="svg/folders/folder.svg" width="48">

<svg width="48" height="48"><use href="sprite.svg#folder"/></svg>

<link rel="stylesheet" href="aero-icons.css">
<i class="aero aero-folder" style="font-size:48px"></i>
```
Cada SVG usa IDs de gradiente con prefijo propio (`folder-blue`), así que se pueden incrustar varios en línea sin choques.
Los textos de las etiquetas de archivo (PDF, DOC...) usan fuentes del sistema (Segoe UI/Arial); si quieres independencia total, conviértelos a trazos en Inkscape.

## Licencia
CC0 / dominio público: úsalo, modifícalo y redistribúyelo libremente.
