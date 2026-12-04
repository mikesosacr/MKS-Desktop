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
function deskApps() {
  const base = Object.values(MKS.apps).filter(a => a.desktop).sort((a, b) => (+a.desktop || 99) - (+b.desktop || 99));
  const order = MKS.data.get('deskOrder', []);                 // orden personalizado que elige el usuario arrastrando
  return [...base].sort((a, b) => {
    const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (+a.desktop || 99) - (+b.desktop || 99);
  });
}
function drawDesk() {
  D.innerHTML = '';
  deskApps().forEach(a => {
    const e = H('div', 'di', D, icon(appIcon(a), 48) + `<div>${esc(a.name)}</div>`); e.dataset.app = a.id;
    e.draggable = true;                                         // TODO arrastrable: apps, archivos y carpetas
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
      ev.dataTransfer.items.clear();                             // quita el fantasma (Files) del arrastre de imagen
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
D.ondragstart = e => {
  const d = e.target.closest('.di');
  if (!d || !d.dataset.app) return;                            // los archivos usan su propio handler (text/mks)
  e.dataTransfer.items.clear();                                // sin esto el <img> mete un archivo fantasma .svg
  e.dataTransfer.setData('text/mks-app', d.dataset.app);
  e.dataTransfer.effectAllowed = 'move';
};
D.ondrop = e => {
  e.preventDefault();
  // 1) reordenar icono de app dentro del escritorio (nunca crea archivo)
  const appId = e.dataTransfer.getData('text/mks-app');
  if (appId) {
    const target = e.target.closest('.di');
    const apps = deskApps();
    const from = apps.findIndex(a => a.id == appId);
    let to = apps.length - 1;
    if (target && target.dataset.app && target.dataset.app != appId) to = apps.findIndex(a => a.id == target.dataset.app);
    if (from >= 0 && to >= 0 && from != to) {
      apps.splice(to, 0, apps.splice(from, 1)[0]);
      MKS.data.set('deskOrder', apps.map(a => a.id));
      drawDesk();                                     // repinta con el orden nuevo
    }
    return;
  }
  // 2) arrastre interno de archivos: mover al escritorio
  const raw = e.dataTransfer.getData('text/mks');
  if (raw) { JSON.parse(raw).forEach(p => { if (FS.dir(p) != '/Escritorio' && !FS.isSystem(p)) FS.move(p, '/Escritorio') }); return }
  // 3) archivos reales de la computadora: importar (sin tocar)
  const f = [...e.dataTransfer.files];
  if (f.length) MKS.importFiles(f, '/Escritorio');
};
document.addEventListener('keydown', e => {
  if (!sel.size || /INPUT|TEXTAREA/.test(e.target.tagName) || e.target.closest('.win')) return;
  const first = [...sel][0];
  if (e.key == 'F2' && sel.size == 1) MKS.rename(first);
  else if (e.key == 'Delete') { [...sel].forEach(p => MKS.del(p)); sel.clear(); paintSel() }
  else if (e.key == 'Enter' && sel.size == 1) MKS.open(first);
});
MKS.on('fs', drawDesk);

/* ---------- sesión MKS (backend real: cookie mks_session) ---------- */
MKS.auth = {
  async session() {
    try {
      const r = await fetch('/auth/session', { credentials: 'same-origin', cache: 'no-store' });
      return await r.json();
    } catch (e) { return { authenticated: false, user: '' } }
  },
  async users() {
    try {
      const r = await fetch('/auth/users', { credentials: 'same-origin', cache: 'no-store' });
      const d = await r.json();
      return Array.isArray(d.users) ? d.users : [];
    } catch (e) { return [] }
  },
  async login(user, pass) {
    const r = await fetch('/auth/login', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user, password: pass })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
    return d;
  },
  async logout() {
    try {
      await fetch('/auth/logout', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: '{}'
      });
    } catch (e) { }
  }
};
const avatarOf = (users, name) => {
  const f = users.find(u => u.name == name);
  return '/svg/' + (f && f.avatar ? f.avatar : 'system/user.svg');
};

/* ---------- pantallas de energía ---------- */
const OV = $('#ov');
const screen = m => { OV.className = 'off'; OV.innerHTML = `<p>${m}</p>`; OV.style.display = 'flex'; OV.onclick = () => OV.style.display = 'none' };
const login = async (closeAll, message) => {
  if (closeAll) for (const w of [...MKS.wins]) await w.close(true);
  OV.className = 'lg';
  OV.innerHTML = `<img id="lgAvatar" src="${IC['user'] || IC.file}" width="96" height="96" alt=""><h2 id="lgTitle">Usuario</h2><div class="login-users" id="lgUsers"></div><input id="lgPass" type="password" placeholder="Contraseña" autocomplete="current-password"><button id="lgGo">Iniciar sesión</button><div class="login-msg">${esc(message || '')}</div>`;
  OV.style.display = 'flex'; OV.onclick = null;
  MKS.closeMenus(); closePop(); openM(false);
  const usersBox = $('#lgUsers'), pass = $('#lgPass'), msg = $('.login-msg', OV), title = $('#lgTitle'), av = $('#lgAvatar');
  const users = await MKS.auth.users();
  let sel = users.length ? users[0].name : '';
  const render = () => {
    usersBox.innerHTML = users.map(u => `<button type="button" class="login-user${u.name == sel ? ' sel' : ''}" data-u="${esc(u.name)}"><img src="${avatarOf(users, u.name)}" alt=""><span>${esc(u.name)}</span>${u.root ? '<em>root</em>' : ''}</button>`).join('');
    title.textContent = sel || 'Usuario';
    av.src = sel ? avatarOf(users, sel) : (IC['user'] || IC.file);
  };
  usersBox.onclick = e => { const b = e.target.closest('[data-u]'); if (!b) return; sel = b.dataset.u; render(); pass.focus() };
  render();
  const submit = async () => {
    if (!sel) { msg.textContent = 'Elige una cuenta autorizada por root.'; return }
    const btn = $('#lgGo'); btn.disabled = true; msg.textContent = 'Verificando…';
    try {
      const d = await MKS.auth.login(sel, pass.value);
      OV.style.display = 'none'; OV.onclick = null;
      MKS.setSet('user', d.user || sel);
      try { const pic = $('#pic'); if (pic) pic.src = avatarOf(users, d.user || sel) } catch (e) { }
      bootDesktop();
    } catch (err) { msg.textContent = err.message; btn.disabled = false }
  };
  $('#lgGo').onclick = submit;
  pass.onkeydown = e => { if (e.key == 'Enter') submit() };
  setTimeout(() => pass.focus(), 60);
};
const sessionExit = async (reloadAfter) => {
  await MKS.auth.logout();
  if (reloadAfter) location.reload();
  else await login(true, 'Sesión finalizada. Elige tu cuenta.');
};
const lockScreen = m => {
  OV.className = 'off'; OV.innerHTML = `<p>${esc(m)}</p>`; OV.style.display = 'flex';
  OV.onclick = async () => {
    OV.onclick = null;
    await MKS.auth.logout();          // apagar/suspender termina la sesión
    await login(false);               // y SIEMPRE lleva a la pantalla de acceso
  };
};

const PW = { 'Cambiar usuario': () => sessionExit(false), 'Cerrar sesión': () => sessionExit(true), 'Bloquear': () => sessionExit(false), 'Reiniciar': async () => { await MKS.auth.logout(); location.reload(); }, 'Suspender': () => lockScreen('Equipo suspendido. Haz clic para continuar.'), 'Apagar': () => lockScreen('El equipo se apagó. Haz clic para encenderlo.') };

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

/* ---------- arranque: la sesión manda ---------- */
let deskBooted = false;
const bootDesktop = async () => {
  if (deskBooted) return; deskBooted = true;
  await FS.load(); MKS.applySet(); drawDesk(); drawMenu(); clk(); setInterval(clk, 10000);
  if (FS.volatile) MKS.toast('Aviso: este navegador no permite guardar archivos. Los cambios se perderán al cerrar.');
  MKS.emit('boot');
};
(async () => {
  const s = await MKS.auth.session();
  if (s.authenticated) {
    MKS.setSet('user', s.user || MKS.set.user);
    try { const users = await MKS.auth.users(); const pic = $('#pic'); if (pic) pic.src = avatarOf(users, s.user) } catch (e) { }
    bootDesktop();
  } else await login(false);   // sin sesión: SIEMPRE pedir contraseña
})();

})();
