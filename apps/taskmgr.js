/* Administrador de tareas: ventanas abiertas, rendimiento del navegador y almacenamiento */
(function () {
const { $, $$, H, esc, icon, fs: FS } = MKS;
function open() {
  let tab = 'apps', sel = null, fps = 0, frames = 0, last = performance.now(), series = { mem: [], fps: [] };
  const w = MKS.win({ title: 'Administrador de tareas', icon: 'task-manager', w: 560, h: 440 });
  w.bd.innerHTML = '<div class="tbar"><button data-t=apps class="on">Aplicaciones</button><button data-t=perf>Rendimiento</button><button data-t=disk>Almacenamiento</button></div><div class="tkb" style="flex:1;overflow:auto"></div><div class="tbar tkf"></div>';
  const B = $('.tkb', w.bd), F = $('.tkf', w.bd); let raf; const loop = t => { frames++; if (t - last >= 1000) { fps = frames * 1000 / (t - last); frames = 0; last = t; series.fps.push(fps); const m = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0; series.mem.push(m); series.fps = series.fps.slice(-60); series.mem = series.mem.slice(-60); draw() } raf = requestAnimationFrame(loop) }; raf = requestAnimationFrame(loop);
  const up = t => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min' };
  const chart = (data, max, col, label) => { const pts = data.map((v, i) => `${i * 5},${60 - Math.min(60, v / max * 60)}`).join(' '); return `<div style="margin:8px 12px"><b>${label}</b><svg viewBox="0 0 300 60" style="width:100%;height:90px;background:#0c1624;border:1px solid #567"><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.5"/></svg></div>` };
  async function draw() {
    $$('.tbar:first-child button', w.bd).forEach(b => b.classList.toggle('on', b.dataset.t == tab));
    if (tab == 'apps') {
      B.innerHTML = '<table class="tkt"><tr><th>Tarea</th><th>Aplicación</th><th>Estado</th><th>Abierta hace</th></tr>' + MKS.wins.map(x => `<tr data-id="${x.id}" class="${sel == x.id ? 'sel' : ''}"><td>${icon(MKS.apps[x.app]?.icon && typeof MKS.apps[x.app].icon == 'string' ? MKS.apps[x.app].icon : 'window', 16)} ${esc(x.title())}</td><td>${esc(MKS.apps[x.app]?.name || '—')}</td><td>${x.min ? 'Minimizada' : x.el.classList.contains('off') ? 'En segundo plano' : 'En primer plano'}</td><td>${up(x.started)}</td></tr>`).join('') + '</table>';
      F.innerHTML = '<button data-a=sw>Cambiar a</button><button data-a=end>Finalizar tarea</button><button data-a=new>Nueva tarea…</button>'; w.status(MKS.wins.length + ' ventana(s) abierta(s)');
    } else if (tab == 'perf') {
      const m = performance.memory, est = await navigator.storage?.estimate?.().catch(() => null);
      B.innerHTML = chart(series.fps, 70, '#4cd964', 'Fotogramas por segundo: ' + fps.toFixed(0)) + (m ? chart(series.mem, Math.max(50, ...series.mem) * 1.2, '#4aa3ff', 'Memoria JS usada: ' + (m.usedJSHeapSize / 1048576).toFixed(1) + ' MB') : '<p style="margin:12px">Este navegador no expone el uso de memoria de JavaScript.</p>') + `<table class="tkt" style="margin:8px 12px;width:auto"><tr><td>Núcleos lógicos</td><td>${navigator.hardwareConcurrency || '?'}</td></tr><tr><td>Memoria del dispositivo</td><td>${navigator.deviceMemory ? '≥ ' + navigator.deviceMemory + ' GB' : 'no disponible'}</td></tr><tr><td>Conexión</td><td>${navigator.onLine ? 'En línea' + (navigator.connection?.effectiveType ? ' (' + navigator.connection.effectiveType + ')' : '') : 'Sin conexión'}</td></tr><tr><td>Almacenamiento del navegador</td><td>${est ? MKS.fmtSize(est.usage) + ' de ' + MKS.fmtSize(est.quota) : 'no disponible'}</td></tr><tr><td>Pantalla</td><td>${innerWidth} × ${innerHeight}</td></tr></table>`; F.innerHTML = ''; w.status('Actualización cada segundo');
    } else {
      const rows = Object.keys(FS.root.c).map(n => [n, FS.size(FS.root.c[n])]), tot = rows.reduce((s, r) => s + r[1], 0) || 1;
      B.innerHTML = '<table class="tkt"><tr><th>Carpeta</th><th>Tamaño</th><th style="width:45%">Uso</th></tr>' + rows.map(([n, s]) => `<tr><td>${icon(MKS.fileIcon('/' + n), 16)} ${n}</td><td>${MKS.fmtSize(s)}</td><td><div style="background:#dde6f0;height:10px"><div style="background:#3c8fd6;height:10px;width:${s / tot * 100}%"></div></div></td></tr>`).join('') + `</table><p style="margin:10px 12px">Total: <b>${MKS.fmtSize(FS.size(FS.root))}</b> · ${FS.volatile ? 'Sin guardado permanente' : 'Guardado en IndexedDB de este navegador'}</p>`; F.innerHTML = ''; w.status('Sistema de archivos virtual');
    }
  }
  w.bd.onclick = async e => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; return draw() }
    const r = e.target.closest('tr[data-id]'); if (r) { sel = r.dataset.id; return draw() }
    const a = e.target.dataset.a, x = MKS.wins.find(y => y.id == sel);
    if (a == 'sw' && x) x.focus(); else if (a == 'end' && x) { if (x == w) return w.close(true); await x.close(true); sel = null; draw() } else if (a == 'new') { const n = await MKS.prompt('Escribe el nombre o id de la aplicación (ej. notepad, paint, terminal):', '', 'Nueva tarea'); if (!n) return; const k = Object.values(MKS.apps).find(p => p.id == n.toLowerCase() || p.name.toLowerCase() == n.toLowerCase()); k ? MKS.launch(k.id) : MKS.alert('No existe esa aplicación. Ids: ' + Object.keys(MKS.apps).join(', ')) }
  };
  const l1 = MKS.on('win-close', () => w.el.isConnected && draw()), l2 = MKS.on('focus', () => w.el.isConnected && tab == 'apps' && draw());
  w.menu([['Archivo', [['Nueva tarea…', '', () => $('[data-a=new]', w.bd)?.click()], ['Salir', '', () => w.close()]]], ['Ver', [['Actualizar ahora', 'F5', draw]]]]); w.keys({ 'f5': draw });
  const oc = w.close; w.close = async f => { const r = await oc(f); if (r) { cancelAnimationFrame(raf); MKS.off('win-close', l1); MKS.off('focus', l2) } return r };
  draw(); return w;
}
MKS.app({ id: 'taskmgr', name: 'Administrador de tareas', icon: 'task-manager', single: true, cat: 'Sistema', open });
})();
