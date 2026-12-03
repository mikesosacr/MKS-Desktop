'use strict';
/* =====================================================================
   MKS Desktop · kernel.js
   Núcleo: utilidades, ajustes, sistema de archivos virtual (IndexedDB),
   diálogos, menús, gestor de ventanas y registro de aplicaciones.
   Todo se expone en el objeto global MKS (ver manual/MANUAL.md).
   ===================================================================== */
(function () {
const IC = window.ICONS;
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const H = (t, c, p, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; if (p) p.append(e); return e };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (n, w) => `<img src="${IC[n] || IC.file}"${w ? ` width="${w}" height="${w}"` : ''} alt="">`;
const MKS = window.MKS = { $, $$, H, esc, icon, IC, apps: {}, wins: [] };

/* ---------- bus de eventos ---------- */
const bus = {};
MKS.on = (e, f) => ((bus[e] = bus[e] || []).push(f), f);
MKS.off = (e, f) => bus[e] = (bus[e] || []).filter(x => x !== f);
MKS.emit = (e, a) => (bus[e] || []).slice().forEach(f => { try { f(a) } catch (x) { console.error(x) } });

/* ---------- datos pequeños (localStorage con prefijo mks.) ---------- */
MKS.data = {
  get(k, d) { try { const v = localStorage['mks.' + k]; return v == null ? d : JSON.parse(v) } catch (e) { return d } },
  set(k, v) { try { localStorage['mks.' + k] = JSON.stringify(v) } catch (e) { MKS.toast('No hay espacio para guardar los datos') } }
};

/* ---------- ajustes del sistema ---------- */
MKS.WP = [['Azul', 'linear-gradient(160deg,#2a6fc0,#8fd0f5 55%,#4cae2e 130%)'], ['Atardecer', 'linear-gradient(160deg,#2b1055,#d4506b 60%,#ffb347)'], ['Bosque', 'linear-gradient(160deg,#0f3d2e,#3a9d5d 60%,#cfe8a9)'], ['Grafito', 'linear-gradient(160deg,#1a202a,#4e5866 70%,#8e99a7)']];
MKS.COLORS = [['Azul', '70,130,200'], ['Verde', '60,150,100'], ['Rojo', '190,70,70'], ['Violeta', '130,90,190'], ['Naranja', '210,130,50'], ['Gris', '110,120,135']];
const DEF = { user: 'Usuario', wall: 0, wallPath: '', hue: '70,130,200', glass: .62, h24: true, vol: .8 };
MKS.set = { ...DEF, ...MKS.data.get('set', {}) };
MKS.setSet = (k, v) => { MKS.set[k] = v; MKS.data.set('set', MKS.set); MKS.applySet(); MKS.emit('settings', k) };
MKS.applySet = () => {
  const r = document.documentElement.style, s = MKS.set;
  r.setProperty('--win', s.hue); r.setProperty('--gl', s.glass);
  let bg = (MKS.WP[s.wall] || MKS.WP[0])[1];
  if (s.wallPath && MKS.fs.get(s.wallPath)) bg = `url(${MKS.fs.url(s.wallPath)}) center/cover no-repeat`;
  document.body.style.background = bg;
  const u = $('#uname'); if (u) u.textContent = s.user;
};

/* ---------- utilidades varias ---------- */
MKS.fmtSize = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
MKS.fmtDate = t => new Date(t).toLocaleString('es-CR', { dateStyle: 'short', timeStyle: 'short' });
MKS.download = (name, data, type) => { const b = data instanceof Blob ? data : new Blob([data], { type: type || 'text/plain' }); const a = H('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) };
MKS.pickReal = (accept, multiple) => new Promise(res => { const i = H('input'); i.type = 'file'; if (accept) i.accept = accept; i.multiple = !!multiple; i.onchange = () => res([...i.files]); i.click() });
MKS.keys = (el, map) => el.addEventListener('keydown', e => { const k = (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey ? 'shift+' : '') + e.key.toLowerCase(); const f = map[k]; if (f) { e.preventDefault(); e.stopPropagation(); f(e) } });

/* ---------- notificaciones ---------- */
MKS.notes = [];
MKS.toast = m => {
  MKS.notes.unshift({ m, t: Date.now() }); MKS.notes.length = Math.min(MKS.notes.length, 30); MKS.emit('notify');
  let box = $('#toasts'); if (!box) { box = H('div', '', document.body); box.id = 'toasts' }
  const t = H('div', 'toast', box, esc(m)); setTimeout(() => t.remove(), 3200);
};

/* =====================================================================
   SISTEMA DE ARCHIVOS VIRTUAL
   Nodo carpeta: {k:'d', c:{nombre:nodo}, m:fecha}
   Nodo archivo: {k:'f', d:string|Blob, t:mime, m:fecha}
   Se guarda entero en IndexedDB ('mks-os' › 'kv' › 'fs').
   ===================================================================== */
const FS = MKS.fs = { root: null, volatile: false };
const DIRS = ['Escritorio', 'Documentos', 'Imágenes', 'Música', 'Videos', 'Descargas', 'Papelera'];
const mkD = () => ({ k: 'd', c: {}, m: Date.now() }), mkF = (d, t) => ({ k: 'f', d, t: t || 'text/plain', m: Date.now() });
const MIME = { txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', xml: 'text/xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac', mp4: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf' };
FS.ext = n => (String(n).match(/\.([^.\/]+)$/) || [])[1]?.toLowerCase() || '';
FS.mime = n => MIME[FS.ext(n)] || 'application/octet-stream';
FS.parts = p => p.split('/').filter(Boolean);
FS.join = (p, n) => (p == '/' ? '' : p) + '/' + n;
FS.dir = p => '/' + FS.parts(p).slice(0, -1).join('/');
FS.base = p => FS.parts(p).pop() || '';
FS.get = p => FS.parts(p).reduce((n, k) => n && n.k == 'd' ? n.c[k] : null, FS.root);
FS.exists = p => !!FS.get(p);
FS.isDir = p => FS.get(p)?.k == 'd';
FS.list = p => { const n = FS.get(p); return n && n.k == 'd' ? Object.keys(n.c).sort((a, b) => (n.c[b].k == 'd') - (n.c[a].k == 'd') || a.localeCompare(b, 'es', { numeric: true })) : [] };
FS.uniq = (dir, name) => { const d = FS.get(dir).c; let m = name, i = 2; while (m in d) m = name.replace(/(\.[^.]*)?$/, ` (${i++})$1`); return m };
FS.size = n => n.k == 'f' ? (n.d instanceof Blob ? n.d.size : new Blob([n.d]).size) : Object.values(n.c).reduce((s, x) => s + FS.size(x), 0);
FS.read = p => FS.get(p)?.d;
FS.text = async p => { const d = FS.read(p); return d instanceof Blob ? await d.text() : d ?? '' };
const UC = new Map();
FS.url = p => { const n = FS.get(p); if (!n || n.k != 'f') return ''; const key = p + '|' + n.m; if (UC.has(key)) return UC.get(key); const d = n.d, b = d instanceof Blob ? d : new Blob([d], { type: n.t || FS.mime(p) }); const u = URL.createObjectURL(b); UC.set(key, u); return u };
FS.write = (p, d, t) => {
  const dir = FS.get(FS.dir(p)); if (!dir || dir.k != 'd') throw Error('La carpeta no existe');
  const n = FS.base(p), f = dir.c[n];
  if (f && f.k == 'f') { f.d = d; f.m = Date.now(); if (t) f.t = t } else dir.c[n] = mkF(d, t || FS.mime(n));
  dir.m = Date.now(); FS.save(); MKS.emit('fs', p); return p;
};
FS.create = (dirp, name, d, t) => FS.write(FS.join(dirp, FS.uniq(dirp, name)), d, t);
FS.mkdir = (dirp, name) => { name = FS.uniq(dirp, name); FS.get(dirp).c[name] = mkD(); FS.save(); MKS.emit('fs', dirp); return FS.join(dirp, name) };
FS.isSystem = p => FS.parts(p).length < 2 && (!FS.parts(p).length || DIRS.includes(FS.parts(p)[0]));
FS.rename = (p, name) => { name = (name || '').trim(); const dir = FS.get(FS.dir(p)); if (!name || /[\/\\]/.test(name) || name in dir.c || FS.isSystem(p)) return false; dir.c[name] = dir.c[FS.base(p)]; delete dir.c[FS.base(p)]; FS.save(); MKS.emit('fs', p); return FS.join(FS.dir(p), name) };
FS.trash = p => {
  if (FS.isSystem(p)) return false; const par = FS.get(FS.dir(p)), n = par.c[FS.base(p)]; if (!n) return false;
  if (p.startsWith('/Papelera/')) delete par.c[FS.base(p)];
  else { const nm = FS.uniq('/Papelera', FS.base(p)); delete par.c[FS.base(p)]; n.o = p; FS.root.c.Papelera.c[nm] = n }
  FS.save(); MKS.emit('fs', p); return true;
};
FS.restore = p => { const n = FS.get(p); if (!n || !n.o) return false; let d = FS.dir(n.o); if (!FS.isDir(d)) d = '/Documentos'; const nm = FS.uniq(d, FS.base(n.o)); delete FS.get('/Papelera').c[FS.base(p)]; delete n.o; FS.get(d).c[nm] = n; FS.save(); MKS.emit('fs', p); return FS.join(d, nm) };
FS.empty = () => { FS.root.c.Papelera.c = {}; FS.save(); MKS.emit('fs', '/Papelera') };
FS.copy = (p, destDir) => { const n = FS.get(p); if (!n || (n.k == 'd' && (destDir + '/').startsWith(p + '/'))) return false; const c = structuredClone(n); delete c.o; c.m = Date.now(); const nm = FS.uniq(destDir, FS.base(p)); FS.get(destDir).c[nm] = c; FS.save(); MKS.emit('fs', destDir); return FS.join(destDir, nm) };
FS.move = (p, destDir) => { const n = FS.get(p); if (!n || FS.isSystem(p) || FS.dir(p) == destDir || (n.k == 'd' && (destDir + '/').startsWith(p + '/'))) return false; const nm = FS.uniq(destDir, FS.base(p)); delete FS.get(FS.dir(p)).c[FS.base(p)]; FS.get(destDir).c[nm] = n; FS.save(); MKS.emit('fs', destDir); return FS.join(destDir, nm) };
FS.seed = () => { const r = mkD(); DIRS.forEach(n => r.c[n] = mkD()); r.c.Documentos.c['Bienvenida.txt'] = mkF('Bienvenido a MKS Desktop.\n\n• Clic derecho en el escritorio o en una carpeta para crear archivos.\n• Arrastra archivos desde tu computadora para importarlos.\n• Abre el manual desde Inicio ▸ Ayuda y soporte.\n'); return r };

/* persistencia en IndexedDB */
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('mks-os', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) });
const kv = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error) }) };
FS.load = async () => {
  try {
    const v = await kv('readonly', s => s.get('fs'));
    if (v && v.k == 'd') FS.root = v;
    else {
      let old; try { old = JSON.parse(localStorage.fs1) } catch (e) { }   // migra el formato antiguo (fs1)
      const conv = o => { const d = mkD(); Object.entries(o).forEach(([k, v]) => d.c[k] = v && typeof v == 'object' ? conv(v) : mkF(String(v))); return d };
      FS.root = old ? conv(old) : FS.seed();
    }
  } catch (e) { FS.root = FS.seed(); FS.volatile = true }
  DIRS.forEach(n => { if (!FS.root.c[n]) FS.root.c[n] = mkD() });
};
let st; FS.save = () => { clearTimeout(st); st = setTimeout(() => { if (!FS.volatile) kv('readwrite', s => s.put(FS.root, 'fs')).catch(() => MKS.toast('No se pudo guardar el sistema de archivos')) }, 250) };

/* tipos e iconos */
const TXT = 'txt md csv json xml log ini cfg yml yaml js ts css py php sql sh bat m3u'.split(' '), IMG = 'png jpg jpeg gif webp bmp svg ico'.split(' '), AUD = 'mp3 wav ogg m4a flac aac'.split(' '), VID = 'mp4 webm ogv mov'.split(' ');
MKS.kind = n => { const e = FS.ext(n); return TXT.includes(e) || !String(n).includes('.') ? 'text' : e == 'html' || e == 'htm' ? 'html' : IMG.includes(e) ? 'image' : AUD.includes(e) ? 'audio' : VID.includes(e) ? 'video' : e == 'pdf' ? 'pdf' : 'other' };
const EXTI = { txt: 'file-text', md: 'file-markdown', html: 'file-html', htm: 'file-html', css: 'file-css', js: 'file-js', ts: 'file-ts', json: 'file-json', xml: 'file-xml', yml: 'file-yaml', yaml: 'file-yaml', py: 'file-python', php: 'file-php', sql: 'file-sql', sh: 'file-shell', bat: 'file-batch', csv: 'file-csv', log: 'file-log', ini: 'file-config', cfg: 'file-config', png: 'file-image', jpg: 'file-image', jpeg: 'file-image', gif: 'file-image', webp: 'file-image', bmp: 'file-image', svg: 'file-svg', mp3: 'file-audio', wav: 'file-audio', ogg: 'file-audio', m4a: 'file-audio', flac: 'file-audio', mp4: 'file-video', webm: 'file-video', pdf: 'file-pdf', zip: 'file-archive', doc: 'file-doc', docx: 'file-doc', xls: 'file-sheet', xlsx: 'file-sheet', ppt: 'file-slides', pptx: 'file-slides', m3u: 'file-playlist', apk: 'file-apk', exe: 'file-exe' };
const FIC = { Escritorio: 'folder-desktop', Documentos: 'folder-documents', 'Imágenes': 'folder-pictures', 'Música': 'folder-music', Videos: 'folder-videos', Descargas: 'folder-downloads', Papelera: 'recycle-bin' };
MKS.FIC = FIC;
MKS.fileIcon = (p, n) => { n = n || FS.get(p); if (!n) return 'file'; if (n.k == 'f') return EXTI[FS.ext(p)] || 'file'; const i = FS.parts(p).length == 1 && FIC[FS.base(p)] || 'folder'; return i == 'recycle-bin' && Object.keys(FS.root.c.Papelera.c).length ? 'recycle-bin-full' : i };

/* importar desde la computadora real */
MKS.importFiles = async (files, dir) => {
  let n = 0;
  for (const f of files) { const k = MKS.kind(f.name); FS.create(dir, f.name, k == 'text' || k == 'html' ? await f.text() : f, f.type || FS.mime(f.name)); n++ }
  MKS.toast(n + ' archivo(s) importado(s) en ' + (dir == '/' ? 'Equipo' : FS.base(dir)));
};
MKS.clip = { mode: '', paths: [] };

/* =====================================================================
   DIÁLOGOS: modal, dlg, alert/confirm/prompt, selector de archivos
   ===================================================================== */
MKS.modal = o => {
  const prev = document.activeElement, ov = H('div', 'mdl', document.body), box = H('div', 'mbx', ov); box.style.width = (o.w || 360) + 'px';
  box.innerHTML = `<div class="mtt">${o.icon ? icon(o.icon, 16) : ''}<span>${esc(o.title || 'MKS Desktop')}</span></div><div class="mbody"></div><div class="mfoot"></div>`;
  const body = $('.mbody', box), foot = $('.mfoot', box); let done; const p = new Promise(r => done = r);
  const kd = e => { if (e.key == 'Escape') { e.stopPropagation(); close(o.cancel === undefined ? null : o.cancel) } };
  const close = v => { ov.remove(); document.removeEventListener('keydown', kd, true); done(v); setTimeout(() => { if (prev && prev.isConnected && prev != document.body) prev.focus(); else MKS.active()?.el.focus({ preventScroll: true }) }, 0) };
  document.addEventListener('keydown', kd, true);
  return { box, body, foot, close, p, ov };
};
MKS.dlg = o => {
  const m = MKS.modal({ title: o.title, icon: o.icon, w: o.w, cancel: null });
  m.body.innerHTML = `<div class="mmsg">${o.icon ? icon(o.icon, 32) : ''}<div>${o.html || esc(o.msg || '').replace(/\n/g, '<br>')}</div></div>` + (o.input != null ? `<input class="minp" value="${esc(o.input)}">` : '');
  const inp = $('.minp', m.body);
  (o.buttons || ['Aceptar']).forEach((b, i) => { const bt = H('button', i == (o.def || 0) ? 'dflt' : '', m.foot, esc(b)); bt.onclick = () => m.close({ i, v: inp ? inp.value : null }) });
  m.box.addEventListener('keydown', e => { if (e.key == 'Enter' && e.target.tagName != 'BUTTON') { e.preventDefault(); $('.dflt', m.foot).click() } });
  setTimeout(() => inp ? (inp.focus(), inp.select()) : $('.dflt', m.foot).focus(), 0);
  return m.p;
};
MKS.alert = (msg, title) => MKS.dlg({ msg, title, icon: 'info' }).then(() => { });
MKS.confirm = async (msg, title) => { const r = await MKS.dlg({ msg, title, icon: 'help', buttons: ['Aceptar', 'Cancelar'] }); return !!r && r.i == 0 };
MKS.prompt = async (msg, def, title) => { const r = await MKS.dlg({ msg, title, input: def || '', buttons: ['Aceptar', 'Cancelar'] }); return r && r.i == 0 ? r.v : null };

/* Selector de archivos: MKS.pick({mode:'open'|'save', exts:['txt'], name:'a.txt', dir:'/Documentos'}) → ruta | null */
MKS.pick = o => {
  const save = o.mode == 'save'; let cur = o.dir && FS.isDir(o.dir) ? o.dir : '/Documentos', sel = '';
  const m = MKS.modal({ title: o.title || (save ? 'Guardar como' : 'Abrir'), icon: 'folder-open', w: 540, cancel: null });
  m.body.innerHTML = `<div class="pk"><div class="pkb"><button data-u title="Subir un nivel">▲</button><input class="pa" readonly>${save ? '<button data-n>Nueva carpeta</button>' : ''}</div><div class="pl"></div><div class="pn"><label>Nombre:</label><input class="pf" value="${esc(o.name || '')}"></div></div>`;
  const L = $('.pl', m.body), A = $('.pa', m.body), N = $('.pf', m.body);
  const okExt = n => !o.exts || o.exts.includes(FS.ext(n));
  const draw = () => {
    A.value = cur == '/' ? 'Equipo' : 'Equipo ▸ ' + FS.parts(cur).join(' ▸ ');
    const names = FS.list(cur).filter(n => FS.isDir(FS.join(cur, n)) || okExt(n));
    L.innerHTML = (cur != '/' ? `<div class="pi" data-up>${icon('folder-open', 18)}<span>..</span></div>` : '') + names.map(n => { const p = FS.join(cur, n); return `<div class="pi${p == sel ? ' sel' : ''}" data-n="${esc(n)}">${icon(MKS.fileIcon(p), 18)}<span>${esc(n)}</span></div>` }).join('') || '<i class="empty">Carpeta vacía</i>';
  };
  const accept = async () => {
    const name = N.value.trim(); if (!name) return;
    const p = FS.join(cur, name);
    if (FS.isDir(p)) { cur = p; N.value = ''; return draw() }
    if (save) { if (FS.exists(p) && !await MKS.confirm(`«${name}» ya existe. ¿Quieres reemplazarlo?`)) return; if (o.exts && !FS.ext(name)) return m.close(p + '.' + o.exts[0]); return m.close(p) }
    if (!FS.exists(p)) return MKS.alert('No se encontró el archivo «' + name + '».'); m.close(p);
  };
  L.onclick = e => { const r = e.target.closest('.pi'); if (!r) return; if (r.dataset.up != null) { cur = FS.dir(cur); sel = ''; return draw() } const p = FS.join(cur, r.dataset.n); if (FS.isDir(p)) return; sel = p; N.value = r.dataset.n; draw() };
  L.ondblclick = e => { const r = e.target.closest('.pi'); if (!r || r.dataset.up != null) return; const p = FS.join(cur, r.dataset.n); if (FS.isDir(p)) { cur = p; sel = ''; N.value = ''; draw() } else accept() };
  m.body.onclick = async e => { if (e.target.dataset.u != null) { cur = FS.dir(cur); draw() } if (e.target.dataset.n != null && e.target.tagName == 'BUTTON') { const nm = await MKS.prompt('Nombre de la carpeta:', 'Nueva carpeta'); if (nm) { cur = FS.mkdir(cur, nm); draw() } } };
  N.onkeydown = e => { if (e.key == 'Enter') accept() };
  const ok = H('button', 'dflt', m.foot, save ? 'Guardar' : 'Abrir'), no = H('button', '', m.foot, 'Cancelar'); ok.onclick = accept; no.onclick = () => m.close(null);
  draw(); setTimeout(() => N.focus(), 0); return m.p;
};

/* =====================================================================
   MENÚ CONTEXTUAL y MENÚ DESPLEGABLE
   Elemento: ['Etiqueta', función, {off:true, check:true}] o '-'
   ===================================================================== */
const CX = H('div', '', document.body); CX.id = 'ctx';
MKS.ctxClose = () => { CX.style.display = 'none' };
MKS.ctx = (e, items) => {
  e.preventDefault && e.preventDefault(); e.stopPropagation && e.stopPropagation(); closeDD();
  CX.innerHTML = ''; items.forEach(it => { if (it == '-') return H('hr', '', CX); const [l, f, op] = it, d = H('div', op?.off ? 'off' : '', CX, (op?.check ? '<b>✔</b>' : '') + esc(l)); if (!op?.off) d.onclick = ev => { ev.stopPropagation(); MKS.ctxClose(); f() } });
  CX.style.display = 'block'; const r = CX.getBoundingClientRect();
  CX.style.left = Math.max(0, Math.min(e.clientX, innerWidth - r.width - 4)) + 'px'; CX.style.top = Math.max(0, Math.min(e.clientY, innerHeight - r.height - 44)) + 'px';
};
const DD = H('div', '', document.body); DD.id = 'dd'; let ddBtn = null;
function closeDD() { DD.style.display = 'none'; if (ddBtn) ddBtn.classList.remove('on'); ddBtn = null }
function showDD(btn, def) {
  closeDD(); MKS.ctxClose(); ddBtn = btn; btn.classList.add('on'); DD.innerHTML = '';
  (typeof def == 'function' ? def() : def).forEach(it => {
    if (it == '-') return H('hr', '', DD);
    const [l, key, f, op0] = it, op = typeof op0 == 'function' ? op0() : op0 || {};
    const d = H('div', op.off ? 'off' : '', DD, `<b>${op.check ? '✔' : ''}</b><span>${esc(l)}</span><u>${esc(key || '')}</u>`);
    if (!op.off) d.onclick = e => { e.stopPropagation(); closeDD(); f() };
  });
  const r = btn.getBoundingClientRect(); DD.style.display = 'block'; DD.style.left = Math.min(r.left, innerWidth - DD.offsetWidth - 4) + 'px'; DD.style.top = r.bottom + 'px';
}
/* MKS.menubar(contenedor, [['Archivo', [[etiqueta, atajo, fn, opciones], '-', ...]], ...]) */
MKS.menubar = (host, defs) => {
  host.innerHTML = ''; defs.forEach(([name, items]) => {
    const b = H('span', '', host, esc(name));
    b.onmousedown = e => { e.preventDefault(); e.stopPropagation(); ddBtn == b ? closeDD() : showDD(b, items) };
    b.onclick = e => e.stopPropagation();   // sin esto, el click posterior cierra el menú (shell.js cierra menús en document.click)
    b.onmouseenter = () => { if (ddBtn && ddBtn != b) showDD(b, items) };
  });
};
document.addEventListener('mousedown', e => { if (!e.target.closest('#dd') && !e.target.closest('.mbar')) closeDD(); if (!e.target.closest('#ctx')) MKS.ctxClose() }, true);
MKS.closeMenus = () => { closeDD(); MKS.ctxClose() };

/* =====================================================================
   GESTOR DE VENTANAS
   const w = MKS.win({title, icon, w, h, beforeClose, onclose});
   w.bd (contenido) · w.menu(defs) · w.status(a,b,c) · w.keys({...}) · w.title(s)
   ===================================================================== */
let Z = 10;
MKS.win = o => {
  const el = H('div', 'win', $('#wins')), t = H('div', 'task', $('#tasks')), n = MKS.wins.length;
  el.style.cssText = `left:${o.x ?? 60 + n % 8 * 28}px;top:${o.y ?? 24 + n % 8 * 28}px;width:${Math.min(o.w || 560, innerWidth - 20)}px;height:${Math.min(o.h || 380, innerHeight - 60)}px`;
  el.tabIndex = -1; if (o.fixed) el.classList.add('fixed');
  el.innerHTML = `<div class="tb">${icon(o.icon, 16)}<span></span><div class="wb"><img data-k="n" src="${IC['win-minimize']}"><img data-k="m" src="${IC['win-maximize']}"><img data-k="x" src="${IC['win-close']}"></div></div><div class="cl"><div class="mbar" hidden></div><div class="bd"></div><div class="sbar" hidden></div></div>`;
  t.innerHTML = icon(o.icon, 20) + '<span></span>';
  const w = {
    el, t, bd: $('.bd', el), min: false, app: o.app, id: ++Z + '' + Math.random().toString(36).slice(2, 6), started: Date.now(),
    title(s) { if (s === undefined) return w._t; w._t = s; $('.tb span', el).textContent = s; $('span', t).textContent = s; t.title = s },
    focus() { w.min = false; el.style.display = ''; el.style.zIndex = ++Z; MKS.wins.forEach(x => { x.el.classList.toggle('off', x != w); x.t.classList.toggle('on', x == w) }); if (!el.contains(document.activeElement)) el.focus({ preventScroll: true }); MKS.emit('focus', w) },
    minimize() { w.min = true; el.style.display = 'none'; t.classList.remove('on'); const nx = topWin(); nx && nx.focus() },
    toggleMax() { const m = el.classList.toggle('max'); $('[data-k=m]', el).src = IC[m ? 'win-restore' : 'win-maximize']; MKS.emit('resize', w) },
    async close(force) {
      if (!force && o.beforeClose && await o.beforeClose() === false) return false;
      o.onclose && o.onclose(); el.remove(); t.remove(); MKS.wins = MKS.wins.filter(x => x != w); const nx = topWin(); nx && nx.focus(); MKS.emit('win-close', w); return true;
    },
    menu(defs) { const b = $('.mbar', el); b.hidden = false; MKS.menubar(b, defs) },
    status(...a) { const s = $('.sbar', el); s.hidden = false; s.innerHTML = a.map(x => `<span>${esc(x)}</span>`).join('') },
    keys(map) { MKS.keys(el, map) }
  };
  w.title(o.title || '');
  MKS.wins.push(w);
  t.onclick = () => w.min || !t.classList.contains('on') ? w.focus() : w.minimize();
  t.oncontextmenu = e => MKS.ctx(e, [['Restaurar', () => { el.classList.remove('max'); w.focus() }], ['Minimizar', () => w.minimize()], ['Maximizar', () => { if (!el.classList.contains('max')) w.toggleMax(); w.focus() }], '-', ['Cerrar', () => w.close()]]);
  el.onpointerdown = () => { t.classList.contains('on') || w.focus(); setTimeout(() => { if (!el.contains(document.activeElement)) el.focus({ preventScroll: true }) }, 0) };
  const tb = $('.tb', el), W = $('#wins');
  $('.wb', el).onclick = e => { const k = e.target.dataset.k; k == 'x' ? w.close() : k == 'n' ? w.minimize() : k == 'm' && w.toggleMax() };
  tb.ondblclick = e => { if (!e.target.closest('.wb') && !o.fixed) w.toggleMax() };
  tb.onpointerdown = e => {
    if (e.target.closest('.wb') || el.classList.contains('max') || e.button) return;
    const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop; W.classList.add('drag'); tb.setPointerCapture(e.pointerId);
    tb.onpointermove = m => { el.style.left = m.clientX - dx + 'px'; el.style.top = Math.max(0, Math.min(m.clientY - dy, innerHeight - 80)) + 'px' };
    tb.onpointerup = m => { tb.onpointermove = tb.onpointerup = null; W.classList.remove('drag');
      if (o.fixed) return;
      if (m.clientY <= 0) w.toggleMax();
      else if (m.clientX <= 2) el.style.cssText += ';left:0;top:0;width:50%;height:calc(100% - 40px)';
      else if (m.clientX >= innerWidth - 3) el.style.cssText += ';left:50%;top:0;width:50%;height:calc(100% - 40px)'; };
  };
  new ResizeObserver(() => MKS.emit('resize', w)).observe(el);
  w.focus(); return w;
};
const topWin = () => MKS.wins.filter(x => !x.min).sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)[0];
MKS.active = () => MKS.wins.find(x => x.t.classList.contains('on'));

/* =====================================================================
   REGISTRO DE APLICACIONES
   MKS.app({id, name, icon, open(arg), pin, desktop, single, ext, file, cat})
   ===================================================================== */
MKS.app = d => (MKS.apps[d.id] = d);
MKS.launch = (id, arg) => {
  const a = MKS.apps[id]; if (!a) { MKS.toast('Aplicación no encontrada: ' + id); return null }
  if (a.single) { const w = MKS.wins.find(x => x.app == id); if (w) { w.focus(); arg && w.onarg && w.onarg(arg); return w } }
  const w = a.open(arg, a); if (w && !w.app) w.app = id; return w;
};
MKS.open = async p => {
  const n = MKS.fs.get(p); if (!n) return;
  if (n.k == 'd') return MKS.launch('explorer', p);
  const ext = FS.ext(p), a = Object.values(MKS.apps).find(x => x.ext && x.ext.includes(ext));
  if (a) return MKS.launch(a.id, { path: p });
  const r = await MKS.dlg({ msg: `No hay un programa asociado a «.${ext || 'sin extensión'}».\n¿Quieres abrirlo con otro programa?`, icon: 'help', buttons: ['Elegir programa', 'Cancelar'] });
  if (r && r.i == 0) MKS.openWith(p);
};
MKS.openWith = p => {
  const list = Object.values(MKS.apps).filter(a => a.file), m = MKS.modal({ title: 'Abrir con', icon: 'apps', w: 320, cancel: null });
  m.body.innerHTML = '<div class="pl" style="height:200px">' + list.map(a => `<div class="pi" data-i="${a.id}">${icon(a.icon, 20)}<span>${esc(a.name)}</span></div>`).join('') + '</div>';
  m.body.onclick = e => { const r = e.target.closest('.pi'); if (r) { m.close(); MKS.launch(r.dataset.i, { path: p }) } };
  const no = H('button', '', m.foot, 'Cancelar'); no.onclick = () => m.close(null);
};
})();
