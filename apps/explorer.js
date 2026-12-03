/* Explorador de archivos + Papelera */
(function () {
const { $, $$, H, esc, icon, fs: FS } = MKS;
function open(arg) {
  let path = typeof arg == 'string' ? arg : arg?.path || '/'; if (!FS.isDir(path)) path = '/';
  let hist = [path], hi = 0, sel = new Set(), last = '', view = MKS.data.get('exview', 'icons'), q = '';
  const w = MKS.win({ title: 'Equipo', icon: 'computer', w: 720, h: 460 });
  w.bd.innerHTML = `<div class="tbar"><button data-a="b" title="Atrás (Alt+←)">◀</button><button data-a="f" title="Adelante (Alt+→)">▶</button><button data-a="u" title="Subir un nivel (Retroceso)">▲</button><input class="addr" style="flex:1;min-width:120px"><input class="srch" placeholder="Buscar aquí" style="width:140px"></div><div class="tbar xt" hidden><button data-a="rs">Restaurar selección</button><button data-a="et">Vaciar papelera</button></div><div class="ex"><div class="side"></div><div class="files"></div></div>`;
  const A = $('.addr', w.bd), S = $('.srch', w.bd), F = $('.files', w.bd), SD = $('.side', w.bd);
  SD.innerHTML = `<div data-p="/">${icon('computer', 18)}<span>Equipo</span></div>` + Object.keys(MKS.FIC).map(n => `<div data-p="/${n}">${icon(MKS.fileIcon('/' + n), 18)}<span>${n}</span></div>`).join('');
  const parse = v => { v = v.replace(/^\s*Equipo/, '').replace(/\s*▸\s*/g, '/').trim(); if (!v.startsWith('/')) v = '/' + v; return v.replace(/\/+$/, '') || '/' };
  const goto = (p, push = true) => { if (!FS.isDir(p)) return MKS.toast('No se encontró la carpeta ' + p); if (push) { hist = hist.slice(0, hi + 1); hist.push(p); hi++ } path = p; sel.clear(); q = S.value = ''; draw() };
  const items = () => {
    if (!q) return FS.list(path).map(n => FS.join(path, n));
    const out = []; (function walk(p) { FS.list(p).forEach(n => { const c = FS.join(p, n); if (n.toLowerCase().includes(q)) out.push(c); if (FS.isDir(c) && out.length < 200) walk(c) }) })(path); return out;
  };
  let cur = [];
  function draw() {
    cur = items(); [...sel].forEach(p => { if (!FS.exists(p)) sel.delete(p) });
    A.value = path == '/' ? 'Equipo' : 'Equipo ▸ ' + FS.parts(path).join(' ▸ '); w.title(path == '/' ? 'Equipo' : FS.base(path));
    $('.xt', w.bd).hidden = !path.startsWith('/Papelera');
    $$('div', SD).forEach(d => d.classList.toggle('cur', d.dataset.p == '/' + (FS.parts(path)[0] || '')));
    F.className = 'files' + (view == 'list' ? ' list' : '');
    F.innerHTML = cur.map(p => {
      const n = FS.get(p), nm = FS.base(p), img = n.k == 'f' && MKS.kind(nm) == 'image' ? `<img src="${FS.url(p)}" style="object-fit:contain">` : icon(MKS.fileIcon(p, n), view == 'list' ? 20 : 40);
      return `<div class="fi${sel.has(p) ? ' sel' : ''}" draggable="true" data-p="${esc(p)}">${img}<span>${esc(nm)}</span>${view == 'list' ? `<small>${n.k == 'f' ? MKS.fmtSize(FS.size(n)) : 'Carpeta'} · ${MKS.fmtDate(n.m)}</small>` : ''}</div>`;
    }).join('') || `<i class="empty">${q ? 'Sin resultados' : 'Esta carpeta está vacía'}</i>`;
    $('[data-a=b]', w.bd).disabled = hi == 0; $('[data-a=f]', w.bd).disabled = hi >= hist.length - 1; $('[data-a=u]', w.bd).disabled = path == '/';
    stat();
  }
  const stat = () => w.status(cur.length + ' elemento(s)', sel.size ? sel.size + ' seleccionado(s)' : '', FS.volatile ? 'Sin guardado permanente' : 'Guardado en este navegador');
  /* marcar la selección sin redibujar (si se redibuja entre clics, el doble clic se pierde) */
  const paintSel = () => { $$('.fi', F).forEach(x => x.classList.toggle('sel', sel.has(x.dataset.p))); stat() };
  const onFs = MKS.on('fs', () => w.el.isConnected && draw());
  const act = {
    cut: () => { if (sel.size) MKS.clip = { mode: 'cut', paths: [...sel] } }, copy: () => { if (sel.size) MKS.clip = { mode: 'copy', paths: [...sel] } },
    paste: () => MKS.paste(path), all: () => { cur.forEach(p => sel.add(p)); paintSel() },
    del: async () => { for (const p of [...sel]) await MKS.del(p) }, ren: () => sel.size == 1 && MKS.rename([...sel][0]),
    newf: async () => { const n = await MKS.prompt('Nombre de la carpeta:', 'Nueva carpeta', 'Nueva carpeta'); n && FS.mkdir(path, n) },
    newt: () => FS.create(path, 'Nuevo documento.txt', ''),
    imp: async () => { const f = await MKS.pickReal('', true); f.length && MKS.importFiles(f, path) },
    term: () => MKS.launch('terminal', { cwd: path }),
    view: v => { view = v; MKS.data.set('exview', v); draw() }
  };
  w.menu([['Archivo', [['Nueva ventana', '', () => MKS.launch('explorer', path)], ['Nueva carpeta', 'Ctrl+Mayús+N', act.newf], ['Nuevo documento de texto', '', act.newt], ['Importar archivos desde mi equipo…', '', act.imp], '-', ['Abrir seleccionado', 'Enter', () => sel.size == 1 && MKS.open([...sel][0])], ['Propiedades', '', () => MKS.props(sel.size == 1 ? [...sel][0] : path)], '-', ['Cerrar', '', () => w.close()]]],
  ['Edición', [['Cortar', 'Ctrl+X', act.cut], ['Copiar', 'Ctrl+C', act.copy], ['Pegar', 'Ctrl+V', act.paste, () => ({ off: !MKS.clip.paths.length })], '-', ['Seleccionar todo', 'Ctrl+A', act.all], ['Cambiar nombre', 'F2', act.ren], ['Eliminar', 'Supr', act.del]]],
  ['Ver', [['Iconos', '', () => act.view('icons'), () => ({ check: view == 'icons' })], ['Lista con detalles', '', () => act.view('list'), () => ({ check: view == 'list' })], '-', ['Actualizar', 'F5', draw]]],
  ['Herramientas', [['Abrir Terminal aquí', '', act.term], ['Descargar seleccionado a mi equipo', '', () => { const p = [...sel][0]; p && FS.get(p).k == 'f' && MKS.download(FS.base(p), FS.read(p), FS.get(p).t) }]]]]);
  w.keys({ 'ctrl+x': act.cut, 'ctrl+c': act.copy, 'ctrl+v': act.paste, 'ctrl+a': act.all, 'f2': act.ren, 'delete': act.del, 'f5': draw, 'alt+arrowleft': () => hi && goto(hist[--hi], false), 'alt+arrowright': () => hi < hist.length - 1 && goto(hist[++hi], false), 'ctrl+shift+n': act.newf });
  w.el.addEventListener('keydown', e => { if (e.target.tagName == 'INPUT') return; if (e.key == 'Enter' && sel.size == 1) MKS.open([...sel][0]); if (e.key == 'Backspace') path != '/' && goto(FS.dir(path)) });
  w.bd.onclick = e => {
    const b = e.target.closest('[data-a]'), s = e.target.closest('.side [data-p]'), f = e.target.closest('.fi');
    if (s) return goto(s.dataset.p);
    if (b) { const a = b.dataset.a; if (a == 'b') hi && goto(hist[--hi], false); else if (a == 'f') hi < hist.length - 1 && goto(hist[++hi], false); else if (a == 'u') goto(FS.dir(path)); else if (a == 'rs') [...sel].forEach(p => FS.restore(p)); else if (a == 'et') MKS.confirm('¿Vaciar la papelera? Esta acción no se puede deshacer.').then(ok => ok && FS.empty()); return }
    if (!f) { if (e.target.closest('.files')) { sel.clear(); paintSel() } return }
    const p = f.dataset.p;
    if (e.shiftKey && last) { const a = cur.indexOf(last), z = cur.indexOf(p); sel.clear(); cur.slice(Math.min(a, z), Math.max(a, z) + 1).forEach(x => sel.add(x)) }
    else if (e.ctrlKey || e.metaKey) sel.has(p) ? sel.delete(p) : sel.add(p); else { sel.clear(); sel.add(p) }
    last = p; paintSel();
  };
  F.ondblclick = e => { const f = e.target.closest('.fi'); if (!f) return; const p = f.dataset.p; FS.isDir(p) ? goto(p) : MKS.open(p) };
  F.oncontextmenu = e => {
    const f = e.target.closest('.fi');
    if (!f) { sel.clear(); paintSel(); return MKS.ctx(e, [...MKS.newMenu(path), '-', ['Iconos', () => act.view('icons'), { check: view == 'icons' }], ['Lista con detalles', () => act.view('list'), { check: view == 'list' }], ['Actualizar', draw]]) }
    const p = f.dataset.p; if (!sel.has(p)) { sel.clear(); sel.add(p); paintSel() }
    MKS.ctx(e, sel.size > 1 ? [['Cortar', act.cut], ['Copiar', act.copy], ['Eliminar', act.del]] : MKS.fileMenu(p, FS.isDir(p) ? [['Abrir Terminal aquí', () => MKS.launch('terminal', { cwd: p })]] : []));
  };
  /* arrastrar y soltar: mover entre carpetas e importar desde la computadora */
  F.ondragstart = e => { const f = e.target.closest('.fi'); if (!f) return; const p = f.dataset.p; if (!sel.has(p)) { sel.clear(); sel.add(p); paintSel() } e.dataTransfer.items.clear(); e.dataTransfer.setData('text/mks', JSON.stringify([...sel])) };
  const drop = (e, dest) => { e.preventDefault(); e.stopPropagation(); const raw = e.dataTransfer.getData('text/mks'); if (raw) JSON.parse(raw).forEach(p => FS.move(p, dest)); else if (e.dataTransfer.files.length) MKS.importFiles([...e.dataTransfer.files], dest) };
  F.ondragover = e => e.preventDefault();
  F.ondrop = e => { const f = e.target.closest('.fi'); drop(e, f && FS.isDir(f.dataset.p) ? f.dataset.p : path) };
  SD.ondragover = e => e.preventDefault(); SD.ondrop = e => { const s = e.target.closest('[data-p]'); s && drop(e, s.dataset.p) };
  A.onkeydown = e => { if (e.key == 'Enter') goto(parse(A.value)) };
  S.oninput = () => { q = S.value.trim().toLowerCase(); sel.clear(); draw() };
  w.onclose = null; const oc = w.close; w.close = async f => { const r = await oc(f); MKS.off('fs', onFs); return r };
  draw(); return w;
}
MKS.app({ id: 'explorer', name: 'Explorador', icon: 'computer', pin: 1, desktop: 1, cat: 'Sistema', open });
MKS.app({ id: 'trash', name: 'Papelera', icon: () => MKS.fileIcon('/Papelera'), desktop: 2, cat: 'Sistema', open: () => MKS.launch('explorer', '/Papelera') });
})();
