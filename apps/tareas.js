/* Tareas: ejemplo completo de app pequeña (lista de pendientes con persistencia).
   Es el ejemplo que se explica paso a paso en manual/MANUAL.md, capítulo 4. */
(function () {
  const { $, H, esc } = MKS;                          // utilidades del kernel
  const KEY = 'tareas';                               // clave en MKS.data (localStorage con prefijo mks.)

  function open() {                                   // se llama cada vez que se inicia la app
    let items = MKS.data.get(KEY, []), filter = 'todas';
    const w = MKS.win({ title: 'Tareas', icon: 'ok', w: 380, h: 440 });   // 1) crear la ventana
    w.bd.innerHTML = `<div class="tbar"><input class="tin2" placeholder="Nueva tarea y Enter" style="flex:1"><button data-a="add">Añadir</button></div>
      <div class="tlist" style="flex:1;overflow:auto"></div>`;                 // 2) dibujar la interfaz dentro de w.bd
    const L = $('.tlist', w.bd), I = $('.tin2', w.bd);

    const save = () => MKS.data.set(KEY, items);      // 3) persistir
    function draw() {
      const vis = items.map((t, i) => ({ ...t, i })).filter(t => filter == 'todas' || (filter == 'activas') == !t.done);
      L.innerHTML = vis.map(t => `<div class="cev"><input type="checkbox" data-c="${t.i}"${t.done ? ' checked' : ''}>
        <span style="flex:1;${t.done ? 'text-decoration:line-through;color:#889' : ''}">${esc(t.t)}</span>
        <button class="btn" data-x="${t.i}">✕</button></div>`).join('') || '<i class="empty" style="padding:20px">No hay tareas aquí.</i>';
      w.status(items.filter(t => !t.done).length + ' pendiente(s)', items.length + ' en total', 'Filtro: ' + filter);
    }
    const add = () => { const t = I.value.trim(); if (!t) return; items.unshift({ t, done: false }); I.value = ''; save(); draw() };

    w.bd.onclick = e => {                             // 4) eventos
      if (e.target.dataset.a == 'add') add();
      if (e.target.dataset.x != null) { items.splice(+e.target.dataset.x, 1); save(); draw() }
    };
    w.bd.onchange = e => { if (e.target.dataset.c != null) { items[+e.target.dataset.c].done = e.target.checked; save(); draw() } };
    I.onkeydown = e => { if (e.key == 'Enter') add() };

    w.menu([                                          // 5) menús (opcional)
      ['Archivo', [['Borrar completadas', '', () => { items = items.filter(t => !t.done); save(); draw() }], ['Salir', '', () => w.close()]]],
      ['Ver', ['todas', 'activas', 'completadas'].map(f => [f[0].toUpperCase() + f.slice(1), '', () => { filter = f; draw() }, () => ({ check: filter == f })])]
    ]);
    draw(); I.focus(); return w;                      // 6) devolver la ventana
  }
  // 7) registrar la app: aparecerá en «Todos los programas» (y en el escritorio si pones desktop:N)
  MKS.app({ id: 'tareas', name: 'Tareas', icon: 'ok', cat: 'Accesorios', open });
})();
