'use strict';
/* =====================================================================
   MKS Desktop · shell.js
   Escritorio, menú de inicio, bandeja del sistema, pantallas de energía,
   acciones compartidas de archivos (menús, pegar, propiedades) y arranque.
   Se carga DESPUÉS de kernel.js y de todas las apps.
   ===================================================================== */
(function () {
const { $, $$, H, esc, icon, IC, fs: FS } = MKS;
const appIcon = a => typeof a.icon == 'function' ? a.icon() : a.icon;

/* ---------- acciones compartidas sobre archivos (las usan Escritorio y Explorador) ---------- */
MKS.rename = async p => { const n = FS.base(p), m = await MKS.prompt('Nuevo nombre:', n, 'Cambiar nombre'); if (m && m != n && !FS.rename(p, m)) MKS.alert('No se pudo cambiar el nombre. Revisa que no exista otro elemento con ese nombre ni use «/».') };
MKS.del = async p => {
  if (FS.isSystem(p)) return MKS.alert('Las carpetas del sistema no se pueden eliminar.');
  if (p.startsWith('/Papelera/')) { if (await MKS.confirm(`¿Eliminar «${FS.base(p)}» de forma permanente?`)) FS.trash(p) }
  else FS.trash(p);
};
MKS.paste = dir => {
  const c = MKS.clip; if (!c.paths.length) return;
  c.paths.forEach(p => c.mode == 'cut' ? FS.move(p, dir) : FS.copy(p, dir)); if (c.mode == 'cut') MKS.clip = { mode: '', paths: [] };
};
MKS.props = p => { const n = FS.get(p); MKS.dlg({ title: 'Propiedades', icon: MKS.fileIcon(p), html: `<b>${esc(FS.base(p) || 'Equipo')}</b><br>Tipo: ${n.k == 'd' ? 'Carpeta' : (FS.ext(p) || 'archivo').toUpperCase()}<br>Ubicación: ${esc(FS.dir(p))}<br>Tamaño: ${MKS.fmtSize(FS.size(n))}<br>Modificado: ${MKS.fmtDate(n.m)}` + (n.k == 'd' ? `<br>Contiene: ${Object.keys(n.c).length} elemento(s)` : '') }) };
MKS.fileMenu = (p, extra = []) => {
  const n = FS.get(p), inTrash = p.startsWith('/Papelera/'), sys = FS.isSystem(p);
  return [['Abrir', () => MKS.open(p)], ...(n.k == 'f' ? [['Abrir con…', () => MKS.openWith(p)]] : []), '-',
    ...(inTrash ? [['Restaurar', () => FS.restore(p)]] : [['Cortar', () => MKS.clip = { mode: 'cut', paths: [p] }, { off: sys }], ['Copiar', () => MKS.clip = { mode: 'copy', paths: [p] }]]),
    ['Cambiar nombre', () => MKS.rename(p), { off: sys || inTrash }], [inTrash ? 'Eliminar definitivamente' : 'Eliminar', () => MKS.del(p), { off: sys }], '-',
    ...(n.k == 'f' ? [['Descargar a mi equipo', () => MKS.download(FS.base(p), FS.read(p), n.t)]] : []), ...extra, ['Propiedades', () => MKS.props(p)]];
};
MKS.newMenu = dir => [
  ['Nueva carpeta', async () => { const n = await MKS.prompt('Nombre de la carpeta:', 'Nueva carpeta', 'Nueva carpeta'); n && FS.mkdir(dir, n) }],
  ['Nuevo documento de texto', () => FS.create(dir, 'Nuevo documento.txt', '')],
  ['Importar archivos desde mi equipo…', async () => { const f = await MKS.pickReal('', true); f.length && MKS.importFiles(f, dir) }],
  ['Pegar', () => MKS.paste(dir), { off: !MKS.clip.paths.length }],
  ...(dir == '/Papelera' ? [['Vaciar papelera', async () => { if (await MKS.confirm('¿Vaciar la papelera? Esta acción no se puede deshacer.')) FS.empty() }]] : [])];

/* ---------- escritorio ---------- */
const D = $('#desk');
let sel = new Set();        // selección múltiple de archivos del escritorio
let anchor = null;          // último elemento con clic para selección por rango (Shift)
function paintSel() { $$('.di', D).forEach(x => x.classList.toggle('sel', !!x.dataset.p && sel.has(x.dataset.p))) }
function select(el, ev) {
  if (!el) { sel.clear(); anchor = null; paintSel(); return }
  const p = el.dataset.p;
  if (ev && (ev.ctrlKey || ev.metaKey) && p) {           // Ctrl+clic: alterna en la selección
    sel.has(p) ? sel.delete(p) : sel.add(p); anchor = p;
  } else if (ev && ev.shiftKey && p && anchor) {        // Shift+clic: rango entre anchor y el elemento
    const items = $$('.di', D).filter(x => x.dataset.p);
    const ia = items.findIndex(x => x.dataset.p == anchor), ib = items.findIndex(x => x.dataset.p == p);
    if (ia >= 0 && ib >= 0) { const [a, b] = ia < ib ? [ia, ib] : [ib, ia]; for (let i = a; i <= b; i++) sel.add(items[i].dataset.p) }
  } else {                                               // clic normal: solo este
    sel.clear(); if (p) sel.add(p); anchor = p;
  }
  paintSel();
}
function drawDesk() {
  D.innerHTML = '';
  Object.values(MKS.apps).filter(a => a.desktop).sort((a, b) => (+a.desktop || 99) - (+b.desktop || 99)).forEach(a => {
    const e = H('div', 'di', D, icon(appIcon(a), 48) + `<div>${esc(a.name)}</div>`); e.dataset.app = a.id;
    if (a.id == 'trash') {                                                         // soltar sobre la Papelera = enviar a la papelera
      e.ondragover = ev => { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; e.classList.add('drop') };
      e.ondragleave = () => e.classList.remove('drop');
      e.ondrop = ev => {
        ev.preventDefault(); ev.stopPropagation(); e.classList.remove('drop');
        const raw = ev.dataTransfer.getData('text/mks');
        if (raw) JSON.parse(raw).forEach(p => { if (!FS.isSystem(p) && p != '/Papelera') FS.trash(p) });
      };
    }
    e.ondblclick = () => MKS.launch(a.id);
    e.oncontextmenu = ev => { select(e, ev); MKS.ctx(ev, [['Abrir', () => MKS.launch(a.id)]]) };
  });
  FS.list('/Escritorio').forEach(n => {
    const p = FS.join('/Escritorio', n), e = H('div', 'di', D, icon(MKS.fileIcon(p), 48) + `<div>${esc(n)}</div>`);
    e.dataset.p = p; e.draggable = true;
    if (FS.get(p) && FS.get(p).k == 'd') {                                     // soltar sobre una carpeta del escritorio = mover dentro
      e.ondragover = ev => { ev.preventDefault(); ev.stopPropagation(); ev.dataTransfer.dropEffect = 'move'; e.classList.add('drop') };
      e.ondragleave = () => e.classList.remove('drop');
      e.ondrop = ev => {
        ev.preventDefault(); ev.stopPropagation(); e.classList.remove('drop');
        const raw = ev.dataTransfer.getData('text/mks');
        if (raw) JSON.parse(raw).forEach(q => { if (q != p && FS.dir(q) != p && !FS.isSystem(q)) FS.move(q, p) });
      };
    }
    e.ondragstart = ev => {
      if (!sel.has(p)) { sel.clear(); sel.add(p); paintSel() }
      ev.dataTransfer.setData('text/mks', JSON.stringify([...sel]));
      ev.dataTransfer.effectAllowed = 'move';
    };
    e.ondblclick = () => MKS.open(p);
    e.oncontextmenu = ev => {
      if (!sel.has(p)) { sel.clear(); sel.add(p); paintSel() }
      const extra = sel.size > 1 ? [['Eliminar selección (' + sel.size + ' elementos)', () => { [...sel].forEach(q => MKS.del(q)); sel.clear(); paintSel() }]] : [];
      MKS.ctx(ev, MKS.fileMenu(p, extra));
    };
  });
}
D.onclick = e => select(e.target.closest('.di'), e);
D.oncontextmenu = e => MKS.ctx(e, [...MKS.newMenu('/Escritorio'), '-', ['Personalizar', () => MKS.launch('settings')], ['Abrir Terminal aquí', () => MKS.launch('terminal', { cwd: '/Escritorio' })], ['Actualizar', drawDesk]]);
D.ondragover = e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' };
D.ondrop = e => {
  e.preventDefault();
  // 1) primero el arrastre interno (text/mks): mover, no copiar. Si hay text/mks se ignoran los archivos fantasma del <img>.
  const raw = e.dataTransfer.getData('text/mks');
  if (raw) { JSON.parse(raw).forEach(p => { if (FS.dir(p) != '/Escritorio' && !FS.isSystem(p)) FS.move(p, '/Escritorio') }); return }
  // 2) archivos reales venidos de la computadora: importarlos
  const f = [...e.dataTransfer.files];
  if (f.length) MKS.importFiles(f, '/Escritorio');
};
D.ondragstart = e => { const d = e.target.closest('.di'); if (!d || !d.dataset.p) return; };
document.addEventListener('keydown', e => {
  if (!sel.size || /INPUT|TEXTAREA/.test(e.target.tagName) || e.target.closest('.win')) return;
  const first = [...sel][0];
  if (e.key == 'F2' && sel.size == 1) MKS.rename(first);
  else if (e.key == 'Delete') { [...sel].forEach(p => MKS.del(p)); sel.clear(); paintSel() }
  else if (e.key == 'Enter' && sel.size == 1) MKS.open(first);
});
MKS.on('fs', drawDesk);

/* ---------- pantallas de energía ---------- */
const OV = $('#ov');
const screen = m => { OV.className = 'off'; OV.innerHTML = `<p>${m}</p>`; OV.style.display = 'flex'; OV.onclick = () => OV.style.display = 'none' };
const login = async (closeAll) => {
  if (closeAll) for (const w of [...MKS.wins]) await w.close(true);
  OV.className = 'lg'; OV.innerHTML = `${icon('user', 96)}<h2>${esc(MKS.set.user)}</h2><button>Iniciar sesión</button>`; OV.style.display = 'flex';
  OV.onclick = e => { if (e.target.tagName == 'BUTTON') OV.style.display = 'none' };
};
const PW = { 'Cambiar usuario': () => login(false), 'Cerrar sesión': () => login(true), 'Bloquear': () => login(false), 'Reiniciar': () => location.reload(), 'Suspender': () => screen('Equipo suspendido. Haz clic para continuar.'), 'Apagar': () => screen('El equipo se apagó. Haz clic para encenderlo.') };

/* ---------- menú de inicio ---------- */
const PLACES = [['Documentos', 'folder-documents', () => MKS.launch('explorer', '/Documentos')], ['Imágenes', 'folder-pictures', () => MKS.launch('explorer', '/Imágenes')], ['Música', 'folder-music', () => MKS.launch('explorer', '/Música')], ['Videos', 'folder-videos', () => MKS.launch('explorer', '/Videos')], ['Descargas', 'folder-downloads', () => MKS.launch('explorer', '/Descargas')], ['Equipo', 'computer', () => MKS.launch('explorer', '/')], ['Panel de control', 'control-panel', () => MKS.launch('settings')], ['Administrador de tareas', 'task-manager', () => MKS.launch('taskmgr')], ['Ayuda y soporte', 'help', () => MKS.launch('help')]];
const FLY = [['Cambiar usuario', 'switch-user'], ['Cerrar sesión', 'logout'], ['Bloquear', 'lock'], ['Reiniciar', 'restart'], ['Suspender', 'sleep']];
const row = (l, i, d = '') => `<div class="it" ${d}><img src="${IC[i] || IC.file}"><span>${esc(l)}</span></div>`;
let all = false;
const apps = () => Object.values(MKS.apps).filter(a => !a.hidden);
function findFiles(q, p = '/', out = []) { for (const n of FS.list(p)) { if (out.length > 8) break; const c = FS.join(p, n); if (n.toLowerCase().includes(q) && !c.startsWith('/Papelera')) out.push(c); if (FS.isDir(c) && c != '/Papelera') findFiles(q, c, out) } return out }
function drawMenu() {
  const q = $('#q').value.trim().toLowerCase(); let h;
  if (q) {
    const a = apps().filter(x => x.name.toLowerCase().includes(q)), f = findFiles(q);
    h = a.map(x => row(x.name, appIcon(x), `data-app="${x.id}"`)).join('') + (f.length ? '<div class="sep"></div>' + f.map(p => row(FS.base(p), MKS.fileIcon(p), `data-p="${esc(p)}"`)).join('') : '') || '<div class="it">Sin resultados</div>';
  } else {
    const list = all ? apps().sort((a, b) => a.name.localeCompare(b.name, 'es')) : apps().filter(a => a.pin).sort((a, b) => a.pin - b.pin);
    h = list.map(x => row(x.name, appIcon(x), `data-app="${x.id}"`)).join('') + '<div class="sep"></div>' + `<div class="it all" data-all="1"><img src="${IC[all ? 'menu-arrow-left' : 'menu-arrow-right']}"><b>${all ? 'Atrás' : 'Todos los programas'}</b></div>`;
  }
  $('#L').innerHTML = h;
}
const M = $('#menu'), openM = v => { M.classList.toggle('open', v); $('#orb').classList.toggle('on', v); $('#fly').classList.remove('open'); if (v) { $('#q').value = ''; all = false; drawMenu(); $('#q').focus() } };
$('#orb').onclick = e => { e.stopPropagation(); MKS.closeMenus(); closePop(); openM(!M.classList.contains('open')) };
M.onclick = e => {
  e.stopPropagation(); const it = e.target.closest('.it');
  if (it && it.dataset.all) { all = !all; drawMenu(); return }
  if (it) {
    const d = it.dataset; openM(false);
    if (d.app) MKS.launch(d.app); else if (d.p) MKS.open(d.p); else if (d.place != null) PLACES[d.place][2](); else if (d.pw) PW[d.pw]();
  }
  if (e.target.id == 'arr') $('#fly').classList.toggle('open');
  if (e.target.id == 'off') { openM(false); PW.Apagar() }
};
$('#q').oninput = drawMenu;
$('#R').innerHTML = PLACES.map((x, i) => row(x[0], x[1], `data-place="${i}"`)).join('');
$('#fly').innerHTML = FLY.map(x => row(x[0], x[1], `data-pw="${x[0]}"`)).join('');
$('#pic').src = IC.user;
document.addEventListener('click', () => { MKS.closeMenus(); openM(false); closePop() });
document.addEventListener('keydown', e => { if (e.key == 'Escape') { MKS.closeMenus(); openM(false); closePop() } });

/* ---------- bandeja del sistema ---------- */
const POP = $('#pop'); let popFor = '';
const closePop = () => { POP.style.display = 'none'; popFor = '' };
const pop = (id, html, setup) => { if (popFor == id) return closePop(); POP.innerHTML = html; POP.style.display = 'block'; popFor = id; setup && setup(POP) };
const T = $('#ti');
T.innerHTML = ['wifi', 'volume', 'battery', 'notification'].map(n => `<span data-t="${n}">${icon(n, 16)}</span>`).join('');
const online = () => { $('[data-t=wifi]').title = navigator.onLine ? 'Conectado a Internet' : 'Sin conexión'; $('[data-t=wifi] img').style.opacity = navigator.onLine ? 1 : .4 };
addEventListener('online', online); addEventListener('offline', online); online();
navigator.getBattery?.().then(b => { const u = () => $('[data-t=battery]').title = `Batería: ${Math.round(b.level * 100)}%${b.charging ? ' (cargando)' : ''}`; u(); b.onlevelchange = b.onchargingchange = u });
T.onclick = e => {
  e.stopPropagation(); const k = e.target.closest('[data-t]')?.dataset.t; if (!k) return; openM(false); MKS.closeMenus();
  if (k == 'wifi') MKS.toast(navigator.onLine ? 'Conectado a Internet' : 'Sin conexión a Internet');
  if (k == 'battery') MKS.toast($('[data-t=battery]').title || 'Batería: información no disponible en este navegador');
  if (k == 'volume') pop('vol', `<div class="pv"><b>Volumen: <span>${Math.round(MKS.set.vol * 100)}</span>%</b><input type="range" min="0" max="100" value="${Math.round(MKS.set.vol * 100)}"></div>`, p => { const r = $('input', p); r.oninput = () => { $('span', p).textContent = r.value; MKS.setSet('vol', r.value / 100) } });
  if (k == 'notification') pop('not', '<div class="pn2"><b>Notificaciones</b>' + (MKS.notes.map(n => `<div><small>${new Date(n.t).toLocaleTimeString('es-CR')}</small> ${esc(n.m)}</div>`).join('') || '<i>No hay notificaciones</i>') + '</div>');
};
POP.onclick = e => e.stopPropagation();
const clk = () => {
  const d = new Date(); $('#clk').innerHTML = d.toLocaleTimeString('es-CR', { hour: '2-digit', minute: '2-digit', hour12: !MKS.set.h24 }) + '<br>' + d.toLocaleDateString('es-CR');
  $('#clk').title = d.toLocaleString('es-CR', { dateStyle: 'full' });
};
$('#clk').onclick = e => { e.stopPropagation(); MKS.launch('clock', { tab: 'cal' }) };
MKS.on('settings', clk);
$('#sd').onclick = () => MKS.wins.some(x => !x.min) ? MKS.wins.forEach(x => x.minimize()) : MKS.wins.forEach(x => x.focus());

/* ---------- arranque ---------- */
(async () => {
  await FS.load(); MKS.applySet(); drawDesk(); drawMenu(); clk(); setInterval(clk, 10000);
  if (FS.volatile) MKS.toast('Aviso: este navegador no permite guardar archivos. Los cambios se perderán al cerrar.');
  MKS.emit('boot');
})();
})();
