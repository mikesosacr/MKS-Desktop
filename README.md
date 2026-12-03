# MKS Desktop

Escritorio web estilo Aero Glass con aplicaciones reales y funcionales, 100 % en el navegador.
Fusión de `aero-desktop` (ventanas y apps) y `aero-glass-icons` (iconos y menú de inicio).

## Uso rápido

- Abre `index.html` en Chrome/Edge/Firefox, o sirve la carpeta: `python3 -m http.server 8080`.
- En un VPS: copia toda la carpeta y sírvela como sitio estático (ver `manual/MANUAL.md`, capítulo 2).

## Aplicaciones

Explorador · **MKS Browser** · Bloc de notas · Calculadora · Paint · Reproductor multimedia · Visor de imágenes ·
Terminal · Administrador de tareas · Reloj y calendario · Panel de control · Ayuda · Tareas (ejemplo).

## Manual

`manual/manual.html` (también dentro del escritorio: Inicio ▸ Ayuda y soporte) y `manual/MANUAL.md`.
Explica cómo están hechas las apps y cómo crear nuevas (capítulo 4). Plantilla: `apps/_plantilla.js`.

## Estructura

```
index.html   os/ (kernel, shell, estilos, iconos)   apps/ (una app por archivo)
manual/      svg/ sprite.svg icons.json aero-icons.css preview.html (210 iconos CC0)
extras/start-menu.html (menú de inicio de muestra del paquete original)
```

Los archivos del escritorio se guardan en IndexedDB del navegador; nada se envía a ningún servidor.
