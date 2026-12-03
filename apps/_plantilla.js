/* PLANTILLA DE APLICACIÓN — copia este archivo, cambia «id», «name» e «icon» y añade
   <script src="apps/tu-app.js"></script> en index.html (antes de os/shell.js).
   Los archivos que empiezan por «_» no se cargan por defecto. */
(function () {
  const { $, H, esc } = MKS;

  function open(arg) {                        // arg: lo que pasó quien la lanzó (por ejemplo {path:'/Documentos/a.txt'})
    const w = MKS.win({ title: 'Mi app', icon: 'window', w: 480, h: 320 });
    w.bd.innerHTML = '<div style="padding:16px">Hola desde mi app. arg = ' + esc(JSON.stringify(arg || null)) + '</div>';
    w.menu([['Archivo', [['Salir', '', () => w.close()]]]]);
    w.onarg = a => MKS.toast('Me pasaron otro archivo: ' + (a.path || '?'));   // solo si single:true
    return w;                                  // IMPORTANTE: devolver la ventana
  }

  MKS.app({
    id: 'miapp',            // único, sin espacios
    name: 'Mi app',         // texto en menús y escritorio
    icon: 'window',         // nombre de icono (os/icons.js)
    pin: 0,                 // 1..n = aparece fijada en el menú de inicio (0/omitido = solo «Todos los programas»)
    desktop: 0,             // 1..n = icono en el escritorio, en ese orden
    single: false,          // true = una sola ventana (reutiliza la abierta)
    cat: 'Accesorios',      // categoría informativa
    file: false,            // true = aparece en «Abrir con…»
    ext: [],                // extensiones que abre por defecto, p. ej. ['txt','md']
    open
  });
})();
