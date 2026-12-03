'use strict';
/* ============================================================================
   MKS DESKTOP — shell Aero Glass (estructura y lenguaje visual del paquete
   aero-desktop fused) conectado al backend real de MKS:
     · sesión real con selector de usuario (/auth/users, /auth/login, /auth/avatar)
     · sistema de archivos real del VPS (/api/fs/*)
     · terminal Linux real por WebSocket (/terminal/ws, shell del usuario elegido)
     · equipo, monitor, red y audio reales (/api/system/*)
     · papelera real del servidor (/api/fs/trash)
     · actualizaciones reales (/api/update/*)
   ========================================================================== */
const IC = ICONS,
      $ = (s, e = document) => e.querySelector(s),
      $$ = (s, e = document) => [...e.querySelectorAll(s)];
const H = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) p.append(e); return e; };
const img = (n, w) => `<img src="${IC[n] || ''}"${w ? ` width="${w}" height="${w}"` : ''} alt="">`;
const T = s => {
  const amp = String.fromCharCode(38), lt = String.fromCharCode(60), gt = String.fromCharCode(62),
        qt = String.fromCharCode(34), ap = String.fromCharCode(39);
  const ent = { '&': amp + 'amp;', '<': lt + 'lt;', '>': gt + 'gt;', '"': qt + 'quot;', "'": ap + '#39;' };
  return String(s).replace(/[&<>"']/g, c => ent[c]);
};

/* ============================ sesión MKS ============================ */
const MKS = { user: '', avatar: IC['user'], users: [] };

async function api(url, options) {
  const response = await fetch(url, Object.assign({ cache: 'no-store', credentials: 'same-origin' }, options || {}));
  const type = response.headers.get('Content-Type') || '';
  if (!type.includes('application/json')) {
    if (!response.ok) throw new Error('El servidor respondió HTTP ' + response.status);
    return response;
  }
  const data = await response.json().catch(() => ({ error: 'Respuesta inválida del servidor' }));
  if (!response.ok) throw new Error(data.error || ('HTTP ' + response.status));
  return data;
}
const post = (url, body) => api(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body || {}),
});

function avatarUrl(name) {
  const found = MKS.users.find(u => u.name === name);
  const icon = found && found.avatar ? found.avatar : 'system/user.svg';
  return '/icons/aero-glass/' + icon;
}

/* ============================ sistema de archivos real ============================ */
const HOME = '/home/ubuntu';
const PLACES = [
  { label: 'Escritorio', path: HOME + '/Escritorio', icon: 'folder-desktop' },
  { label: 'Documentos', path: HOME + '/Documentos', icon: 'folder-documents' },
  { label: 'Imágenes', path: HOME + '/Imágenes', icon: 'folder-pictures' },
  { label: 'Descargas', path: HOME + '/Descargas', icon: 'folder-downloads' },
  { label: 'Inicio', path: HOME, icon: 'folder-user' },
  { label: 'Equipo', path: '/', icon: 'computer' },
];
const EXT = {
  txt: 'file-text', md: 'file-markdown', html: 'file-html', css: 'file-css', js: 'file-js',
  json: 'file-json', xml: 'file-xml', yaml: 'file-yaml', sh: 'file-shell', py: 'file-python',
  png: 'file-image', jpg: 'file-image', jpeg: 'file-image', gif: 'file-image', svg: 'file-image',
  webp: 'file-image', bmp: 'file-image', mp3: 'file-audio', wav: 'file-audio', ogg: 'file-audio',
  mp4: 'file-video', mkv: 'file-video', avi: 'file-video', pdf: 'file-pdf', zip: 'file-archive',
  tar: 'file-archive', gz: 'file-archive', doc: 'file-doc', docx: 'file-doc', xls: 'file-sheet',
  xlsx: 'file-sheet', csv: 'file-csv', rtf: 'file-rtf', db: 'file-database', exe: 'file-exe',
  dll: 'file-dll', iso: 'file-iso', log: 'file-log', conf: 'file-config', ini: 'file-config',
};
const ico = name => EXT[(name || '').split('.').pop().toLowerCase()] || 'file';

const fsList = async path => {
  const data = await api('/api/fs/list?path=' + encodeURIComponent(path) + '&sort=name&order=asc');
  return Array.isArray(data.entries) ? data.entries : [];
};
const fsAction = payload => post('/api/fs/action', payload);

function fmtBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes, unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return (value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)) + ' ' + units[unit];
}
function fmtDate(seconds) {
  if (!seconds) return '—';
  return new Date(seconds * 1000).toLocaleString('es-CR', { dateStyle: 'short', timeStyle: 'short' });
}

/* ============================ menú contextual ============================ */
const CX = $('#ctx');
function ctx(e, items) {
  e.preventDefault(); e.stopPropagation();
  CX.innerHTML = '';
  items.forEach(([label, action]) => {
    const item = H('div', '', CX);
    item.textContent = label;
    item.onclick = () => { CX.style.display = 'none'; action && action(); };
  });
  CX.style.display = 'block';
  CX.style.left = Math.min(e.clientX, innerWidth - 190) + 'px';
  CX.style.top = Math.min(e.clientY, innerHeight - items.length * 26 - 50) + 'px';
}

/* ============================ gestor de ventanas ============================ */
let Z = 10, W = [];
function win(o) {
  const el = H('div', 'win', $('#wins')), t = H('div', 'task', $('#tasks'));
  el.style.cssText = `left:${70 + W.length % 8 * 30}px;top:${30 + W.length % 8 * 30}px;width:${o.w || 560}px;height:${o.h || 380}px`;
  el.innerHTML = `<div class="tb">${img(o.icon, 16)}<span>${T(o.title)}</span><div class="wb"><img data-k="n" src="${IC['win-minimize']}"><img data-k="m" src="${IC['win-maximize']}"><img data-k="x" src="${IC['win-close']}"></div></div><div class="bd"></div>`;
  t.innerHTML = img(o.icon, 20) + `<span>${T(o.title)}</span>`;
  const w = {
    el, t, bd: $('.bd', el), min: false,
    title(s) { $('.tb span', el).textContent = s; $('span', t).textContent = s; },
    focus() { w.min = false; el.style.display = ''; el.style.zIndex = ++Z; W.forEach(x => { x.el.classList.toggle('off', x !== w); x.t.classList.toggle('on', x === w); }); },
    minimize() { w.min = true; el.style.display = 'none'; t.classList.remove('on'); },
    close() { o.onclose && o.onclose(); el.remove(); t.remove(); W = W.filter(x => x !== w); const n = W.filter(x => !x.min).pop(); n && n.focus(); },
  };
  W.push(w);
  t.onclick = () => w.min || !t.classList.contains('on') ? w.focus() : w.minimize();
  el.onpointerdown = () => t.classList.contains('on') || w.focus();
  const tb = $('.tb', el);
  const mx = () => { const m = el.classList.toggle('max'); $('[data-k=m]', el).src = IC[m ? 'win-restore' : 'win-maximize']; };
  $('.wb', el).onclick = e => { const k = e.target.dataset.k; k == 'x' ? w.close() : k == 'n' ? w.minimize() : k == 'm' && mx(); };
  tb.ondblclick = e => { if (!e.target.closest('.wb')) mx(); };
  tb.onpointerdown = e => {
    if (e.target.closest('.wb') || el.classList.contains('max')) return;
    const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop;
    tb.setPointerCapture(e.pointerId);
    tb.onpointermove = m => { el.style.left = m.clientX - dx + 'px'; el.style.top = Math.max(0, m.clientY - dy) + 'px'; };
    tb.onpointerup = () => tb.onpointermove = null;
  };
  w.focus();
  return w;
}

/* ============================ Explorador (backend real) ============================ */
let trashCount = 0;

async function refreshTrashIcon() {
  try {
    const data = await api('/api/fs/trash');
    trashCount = Array.isArray(data.items) ? data.items.length : 0;
  } catch (_) { trashCount = 0; }
  const node = $('.di[data-app="trash"]');
  if (node) {
    const picture = node.querySelector('img');
    if (picture) picture.src = IC[trashCount ? 'recycle-bin-full' : 'recycle-bin'];
  }
}

function explorer(start) {
  let path = start || HOME, history = [], entries = [], selection = new Set();
  const w = win({ title: 'Equipo', icon: 'computer', w: 700, h: 460 });
  w.bd.innerHTML = `<div class="nav"><button data-a="b" title="Atrás">◀</button><button data-a="u" title="Subir">▲</button>
    <input class="addr" readonly><button data-a="refresh" title="Actualizar">↻</button>
    <button data-a="new-folder" title="Nueva carpeta">+</button><button data-a="new-file" title="Nuevo archivo">✎</button></div>
    <div class="ex"><div class="side"></div><div class="files"></div></div>
    <div class="fs-status" id="fsStatus-${W.length}">Cargando…</div>`;

  const A = $('.addr', w.bd), F = $('.files', w.bd), S = $('.side', w.bd), ST = $('.fs-status', w.bd);
  S.innerHTML = '<div class="side-title">Lugares</div>' + PLACES.map(p =>
    `<div data-p="${T(p.path)}">${img(p.icon, 18)}<span>${T(p.label)}</span></div>`).join('') +
    '<div class="side-title">Sistema</div>' +
    `<div data-p="/etc">${img('settings', 18)}<span>/etc</span></div>
     <div data-p="/var/log">${img('folder', 18)}<span>/var/log</span></div>
     <div data-trash="1">${img(trashCount ? 'recycle-bin-full' : 'recycle-bin', 18)}<span>Papelera</span></div>`;

  const parentOf = p => {
    const parts = p.split('/').filter(Boolean);
    parts.pop();
    return '/' + parts.join('/');
  };

  async function draw() {
    A.value = path;
    w.title(path === HOME ? 'Equipo' : (path.split('/').filter(Boolean).pop() || 'Equipo'));
    F.innerHTML = '<div class="empty">Cargando…</div>';
    try {
      entries = await fsList(path);
      if (!entries.length) F.innerHTML = '<div class="empty">Esta carpeta está vacía</div>';
      else F.innerHTML = entries.map(e => {
        const icon = e.is_dir ? (e.name === 'Papelera' ? 'recycle-bin' : 'folder') : ico(e.name);
        const size = e.is_dir ? '' : `<small>${fmtBytes(e.size)}</small>`;
        return `<div class="fi" draggable="true" data-path="${T(e.path)}" data-dir="${e.is_dir ? '1' : '0'}">${img(icon, 40)}<span>${T(e.name)}</span>${size}</div>`;
      }).join('');
      ST.textContent = entries.length + (entries.length === 1 ? ' elemento' : ' elementos') + ' · ' + path;
      bindFiles();
    } catch (error) {
      F.innerHTML = `<div class="empty">${T(error.message)}</div>`;
      ST.textContent = 'Sin permiso para leer esta carpeta';
    }
  }

  function bindFiles() {
    $$('.fi', F).forEach(tile => {
      tile.onclick = e => {
        if (!e.ctrlKey && !e.metaKey) { selection.clear(); $$('.fi', F).forEach(x => x.classList.remove('sel')); }
        selection.add(tile.dataset.path);
        tile.classList.add('sel');
        ST.textContent = selection.size + ' seleccionado(s) · ' + path;
      };
      tile.ondblclick = () => {
        const entry = entries.find(e => e.path === tile.dataset.path);
        if (entry && entry.is_dir) { history.push(path); path = entry.path; selection.clear(); draw(); }
        else if (entry) openItem(entry);
      };
      tile.oncontextmenu = e => {
        const entry = entries.find(x => x.path === tile.dataset.path);
        ctx(e, entry ? fileMenu(entry) : newMenu(path));
      };
      tile.ondragstart = e => { e.dataTransfer.setData('text/plain', tile.dataset.path); e.dataTransfer.effectAllowed = 'move'; };
    });
  }

  async function go(next) {
    if (!next || next === path) return;
    history.push(path); path = next; selection.clear(); await draw();
  }

  function newMenu(target) {
    return [
      ['Nueva carpeta', async () => {
        const name = prompt('Nombre de la carpeta:', 'Nueva carpeta');
        if (!name) return;
        try { await fsAction({ action: 'mkdir', path: target, name }); await draw(); }
        catch (error) { alert('No se pudo crear la carpeta: ' + error.message); }
      }],
      ['Nuevo archivo de texto', async () => {
        const name = prompt('Nombre del archivo:', 'Nuevo documento.txt');
        if (!name) return;
        try { await fsAction({ action: 'newfile', path: target, name, content: '' }); await draw(); }
        catch (error) { alert('No se pudo crear el archivo: ' + error.message); }
      }],
    ];
  }

  function fileMenu(entry) {
    return [
      ['Abrir', () => openItem(entry)],
      ['Abrir en Terminal', () => { terminal(entry.is_dir ? entry.path : parentOf(entry.path)); }],
      ['Propiedades', () => showProperties(entry)],
      ['---'],
      ['Copiar', async () => { try { await fsAction({ action: 'copy', path: entry.path, destination: path }); await draw(); } catch (error) { alert(error.message); } }],
      ['Mover a…', async () => {
        const dest = prompt('Ruta de destino:', path);
        if (!dest) return;
        try { await fsAction({ action: 'move', path: entry.path, destination: dest }); await draw(); } catch (error) { alert(error.message); }
      }],
      ['---'],
      ['Cambiar nombre', async () => {
        const name = prompt('Nuevo nombre:', entry.name);
        if (!name || name === entry.name) return;
        try { await fsAction({ action: 'rename', path: entry.path, name }); await draw(); } catch (error) { alert(error.message); }
      }],
      ['Enviar a la Papelera', async () => {
        try { await fsAction({ action: 'trash', path: entry.path }); await draw(); refreshTrashIcon(); }
        catch (error) { alert('No se pudo enviar a la papelera: ' + error.message); }
      }],
    ];
  }

  w.bd.onclick = async e => {
    const b = e.target.closest('[data-a]'), s = e.target.closest('[data-p]'), tr = e.target.closest('[data-trash]');
    if (tr) { trashApp(); return; }
    if (s) { await go(s.dataset.p); return; }
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'b') { const prev = history.pop(); if (prev) { path = prev; await draw(); } }
    else if (a === 'u') await go(parentOf(path));
    else if (a === 'refresh') await draw();
    else if (a === 'new-folder') ctx({ clientX: 120, clientY: 160, preventDefault() {}, stopPropagation() {} }, newMenu(path));
    else if (a === 'new-file') ctx({ clientX: 120, clientY: 160, preventDefault() {}, stopPropagation() {} }, newMenu(path));
  };

  // arrastrar y soltar dentro del explorador
  F.ondragover = e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; };
  F.ondrop = async e => {
    e.preventDefault();
    const source = e.dataTransfer.getData('text/plain');
    if (!source) return;
    try { await fsAction({ action: 'move', path: source, destination: path }); await draw(); }
    catch (error) { alert('No se pudo mover: ' + error.message); }
  };

  draw();
  return w;
}

async function showProperties(entry) {
  const w = win({ title: 'Propiedades', icon: 'info', w: 420, h: 320 });
  const rows = [
    ['Nombre', entry.name], ['Ubicación', entry.path],
    ['Tipo', entry.is_dir ? 'Carpeta' : (EXT[entry.ext] ? entry.ext.toUpperCase() : 'Archivo')],
    ['Tamaño', entry.is_dir ? '—' : fmtBytes(entry.size)],
    ['Modificado', fmtDate(entry.mtime)],
    ['Permisos', entry.mode ? '0' + entry.mode : '—'],
    ['Enlace simbólico', entry.is_symlink ? 'Sí' : 'No'],
  ];
  w.bd.innerHTML = '<div class="props">' + rows.map(r =>
    `<div><b>${T(r[0])}</b><span>${T(r[1])}</span></div>`).join('') + '</div>';
}

function openItem(entry) {
  const ext = (entry.ext || '').toLowerCase();
  if (entry.is_dir) { explorer(entry.path); return; }
  if (['txt', 'md', 'log', 'csv', 'json', 'yaml', 'yml', 'toml', 'ini', 'conf', 'sh', 'py', 'js', 'css', 'html', 'xml', 'rs', 'c', 'h', 'cpp'].includes(ext)) {
    notepad(entry.path, entry.name); return;
  }
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(ext)) { imageViewer(entry); return; }
  const link = document.createElement('a');
  link.href = '/api/fs/download?path=' + encodeURIComponent(entry.path);
  link.download = entry.name;
  document.body.appendChild(link); link.click(); link.remove();
}

/* ============================ Bloc de notas (guarda en el servidor) ============================ */
async function notepad(path, name) {
  const w = win({ title: (name || 'Sin título') + ' - Bloc de notas', icon: 'notepad', w: 560, h: 400 });
  w.bd.innerHTML = '<textarea class="np" spellcheck="false"></textarea><div class="np-status">Cargando…</div>';
  const area = $('.np', w.bd), status = $('.np-status', w.bd);
  let filePath = path, fileName = name, dirty = false;
  if (filePath) {
    try {
      const data = await api('/api/fs/file?path=' + encodeURIComponent(filePath));
      if (data.binary) { status.textContent = 'Archivo binario: no editable como texto.'; area.disabled = true; return; }
      area.value = data.content || '';
      status.textContent = filePath;
    } catch (error) { status.textContent = 'No se pudo abrir: ' + error.message; }
  } else {
    filePath = HOME + '/Escritorio';
    status.textContent = 'Guardar como… (Ctrl+S)';
  }
  area.oninput = () => { dirty = true; status.textContent = 'Modificado sin guardar'; };
  area.onkeydown = e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  };
  async function save() {
    try {
      if (!fileName) {
        fileName = prompt('Guardar como (nombre de archivo):', 'documento.txt');
        if (!fileName) return;
      }
      if (filePath.endsWith('/' + fileName)) {
        await fsAction({ action: 'write', path: filePath, content: area.value });
      } else {
        await fsAction({ action: 'newfile', path: filePath, name: fileName, content: area.value });
        filePath = filePath + '/' + fileName;
      }
      dirty = false;
      status.textContent = 'Guardado · ' + filePath;
      w.title(fileName + ' - Bloc de notas');
    } catch (error) { status.textContent = 'No se pudo guardar: ' + error.message; }
  }
  w.save = save;
  area.focus();
}

/* ============================ Visor de imágenes ============================ */
function imageViewer(entry) {
  const w = win({ title: entry.name, icon: 'file-image', w: 720, h: 520 });
  w.bd.innerHTML = `<div class="nav"><span class="img-name">${T(entry.name)}</span>
    <a class="btn" href="/api/fs/download?path=${encodeURIComponent(entry.path)}" download>Descargar</a></div>
    <div class="img-stage"><img src="/api/fs/download?path=${encodeURIComponent(entry.path)}" alt="${T(entry.name)}"></div>`;
}

/* ============================ Calculadora ============================ */
function calc() {
  const w = win({ title: 'Calculadora', icon: 'calculator', w: 250, h: 350 });
  let expression = '';
  w.bd.innerHTML = '<div class="disp">0</div><div class="calc">' +
    ['C', '(', ')', '÷', 7, 8, 9, '×', 4, 5, 6, '-', 1, 2, 3, '+', 0, '.', '⌫', '='].map(k => `<button>${k}</button>`).join('') + '</div>';
  const D = $('.disp', w.bd);
  w.bd.onclick = ev => {
    if (ev.target.tagName !== 'BUTTON') return;
    const k = ev.target.textContent;
    if (k == 'C') expression = '';
    else if (k == '⌫') expression = expression.slice(0, -1);
    else if (k == '=') {
      try {
        const x = expression.replace(/×/g, '*').replace(/÷/g, '/');
        if (/^[\d+\-*/.() ]+$/.test(x)) expression = String(+(Function('"use strict";return ' + x)()).toFixed(10));
      } catch (_) { expression = 'Error'; }
    } else expression = (expression == 'Error' ? '' : expression) + k;
    D.textContent = expression || '0';
  };
}

/* ============================ Paint (guarda en el servidor) ============================ */
function paint() {
  const w = win({ title: 'Paint', icon: 'paint', w: 660, h: 460 });
  w.bd.innerHTML = `<div class="nav"><input type="color" value="#d9402a"><input type="range" min="1" max="30" value="4">
    <button data-p="clear">Borrar</button><button data-p="save">Guardar en el servidor</button></div>
    <canvas></canvas><div class="np-status" id="paintStatus">Dibuja con el ratón. Ctrl+S guarda como PNG en el Escritorio.</div>`;
  const c = $('canvas', w.bd), [col, sz] = $$('input', w.bd), status = $('#paintStatus', w.bd);
  let g, drawing = false;
  const fit = () => {
    c.width = c.clientWidth || 600; c.height = c.clientHeight || 340;
    g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.lineCap = 'round';
  };
  setTimeout(fit, 0);
  window.addEventListener('resize', fit);
  const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c.onpointerdown = e => { drawing = true; c.setPointerCapture(e.pointerId); g.beginPath(); g.moveTo(...pos(e)); };
  c.onpointermove = e => { if (drawing) { g.strokeStyle = col.value; g.lineWidth = sz.value; g.lineTo(...pos(e)); g.stroke(); } };
  c.onpointerup = () => drawing = false;
  $('[data-p="clear"]', w.bd).onclick = fit;
  $('[data-p="save"]', w.bd).onclick = async () => {
    const name = prompt('Nombre del archivo PNG:', 'dibujo.png');
    if (!name) return;
    try {
      await fsAction({ action: 'newfile', path: HOME + '/Escritorio', name, content: c.toDataURL('image/png') });
      status.textContent = 'Guardado en ' + HOME + '/Escritorio/' + name;
    } catch (error) { status.textContent = 'No se pudo guardar: ' + error.message; }
  };
}

/* ============================ Calendario ============================ */
function calendar() {
  const w = win({ title: 'Calendario', icon: 'calendar', w: 330, h: 320 });
  let d = new Date(); d.setDate(1);
  const draw = () => {
    const first = (d.getDay() + 6) % 7,
          days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
          today = new Date(),
          same = i => i == today.getDate() && d.getMonth() == today.getMonth() && d.getFullYear() == today.getFullYear();
    const head = ['D', 'L', 'M', 'M', 'J', 'V', 'S'].map(x => '<b>' + x + '</b>').join('');
    const blanks = '<i></i>'.repeat(first);
    const cells = Array.from({ length: days }, (_, i) =>
      '<span class="' + (same(i + 1) ? 'hoy' : '') + '">' + (i + 1) + '</span>').join('');
    const title = d.toLocaleDateString('es-CR', { month: 'long', year: 'numeric' });
    w.bd.innerHTML = '<div class="nav cal-nav"><button>&lsaquo;</button><b>' + title + '</b><button>&rsaquo;</button></div>' +
      '<div class="cal-grid">' + head + blanks + cells + '</div>';
  };
  w.bd.onclick = e => {
    if (e.target.tagName !== 'BUTTON') return;
    d.setMonth(d.getMonth() + (e.target.textContent === '\u2039' ? -1 : 1));
    draw();
  };
  draw();
}

/* ============================ Reloj ============================ */
function clockApp() {
  let iv; const w = win({ title: 'Reloj', icon: 'clock', w: 300, h: 190, onclose: () => clearInterval(iv) });
  w.bd.style.cssText += 'align-items:center;justify-content:center;font-size:44px;display:flex';
  const u = () => w.bd.textContent = new Date().toLocaleTimeString('es-CR');
  u(); iv = setInterval(u, 1000);
}

/* ============================ Administrador de tareas ============================ */
function tasks() {
  let iv; const w = win({ title: 'Administrador de tareas', icon: 'task-manager', w: 460, h: 340, onclose: () => clearInterval(iv) });
  const L = () => W.filter(x => x !== w);
  const draw = () => {
    w.bd.innerHTML = '<div style="padding:6px;color:#667">Aplicaciones abiertas</div>' + L().map((x, i) =>
      `<div class="it" data-i="${i}">${$('.tb img', x.el).outerHTML}<span style="flex:1">${T($('.tb span', x.el).textContent)}</span><button>Finalizar</button></div>`).join('');
  };
  w.bd.onclick = e => { if (e.target.tagName == 'BUTTON') { L()[+e.target.parentNode.dataset.i].close(); draw(); } };
  draw(); iv = setInterval(draw, 1500);
}

/* ============================ Navegador ============================ */
function browser() {
  const w = win({ title: 'Navegador', icon: 'browser', w: 780, h: 500 });
  w.bd.innerHTML = `<div class="nav"><input class="addr" placeholder="Escribe una dirección y presiona Enter"></div>
    <iframe style="flex:1;border:0" srcdoc="<p style='font:14px Segoe UI,sans-serif;padding:20px'>Escribe una dirección arriba. Algunos sitios bloquean mostrarse dentro de un marco.</p>"></iframe>`;
  const a = $('.addr', w.bd), f = $('iframe', w.bd);
  a.onkeydown = e => {
    if (e.key == 'Enter') {
      let u = a.value.trim(); if (!u) return;
      if (!/^https?:/.test(u)) u = 'https://' + u;
      f.removeAttribute('srcdoc'); f.src = u; w.title(u);
    }
  };
}

/* ============================ Correo / Chat / Radio / Reproductor / Cámara ============================ */
function mail() {
  const w = win({ title: 'Correo', icon: 'mail', w: 500, h: 380 });
  w.bd.innerHTML = `<div class="nav"><button>Enviar</button></div><div style="padding:8px;display:flex;flex-direction:column;gap:6px;flex:1">
    <input placeholder="Para"><input placeholder="Asunto"><textarea class="np" style="border:1px solid #c5d0dc"></textarea></div>`;
  const [a, b] = $$('input', w.bd), t = $('textarea', w.bd);
  $('button', w.bd).onclick = () => location.href = `mailto:${a.value}?subject=${encodeURIComponent(b.value)}&body=${encodeURIComponent(t.value)}`;
}
function chat() {
  const w = win({ title: 'Chat', icon: 'chat', w: 400, h: 380 }), K = 'mksChat1';
  let messages = []; try { messages = JSON.parse(localStorage[K] || '[]'); } catch (_) { }
  w.bd.innerHTML = '<div class="chat-log"></div><input class="addr" style="margin:6px" placeholder="Mensaje local (sin servidor) y Enter">';
  const L = w.bd.firstChild;
  const draw = () => { L.innerHTML = messages.map(x => `<div style="margin:3px 0"><b>Usuario:</b> ${T(x)}</div>`).join(''); L.scrollTop = 1e5; };
  $('input', w.bd).onkeydown = e => {
    if (e.key == 'Enter' && e.target.value) {
      messages.push(e.target.value); e.target.value = '';
      try { localStorage[K] = JSON.stringify(messages); } catch (_) { }
      draw();
    }
  };
  draw();
}
function radio() {
  const w = win({ title: 'Radio', icon: 'radio', w: 440, h: 230 });
  w.bd.innerHTML = `<div class="nav"><input class="addr" placeholder="URL del stream (mp3/aac) y Enter"></div>
    <div style="padding:16px;text-align:center">${img('broadcast', 64)}<br><audio controls style="width:90%;margin-top:10px"></audio></div>`;
  const a = $('audio', w.bd);
  $('.addr', w.bd).onkeydown = e => {
    if (e.key == 'Enter') { a.src = e.target.value.trim(); a.play().catch(() => { }); w.title('Radio - ' + a.src); }
  };
}
function player() {
  const w = win({ title: 'Reproductor', icon: 'music', w: 500, h: 360 });
  w.bd.innerHTML = `<div class="nav"><input type="file" accept="audio/*,video/*"></div><video controls style="flex:1;min-height:0;background:#000;width:100%"></video>`;
  $('input', w.bd).onchange = e => {
    const f = e.target.files[0];
    if (f) { const v = $('video', w.bd); v.src = URL.createObjectURL(f); v.play(); w.title(f.name); }
  };
}
function camera() {
  let stream; const w = win({ title: 'Cámara', icon: 'camera', w: 500, h: 380, onclose: () => stream && stream.getTracks().forEach(t => t.stop()) });
  w.bd.innerHTML = '<video autoplay playsinline style="flex:1;min-height:0;background:#000;width:100%"></video>';
  (navigator.mediaDevices ? navigator.mediaDevices.getUserMedia({ video: true }) : Promise.reject())
    .then(m => { stream = m; $('video', w.bd).srcObject = m; })
    .catch(() => w.bd.innerHTML = '<p style="padding:16px">No se pudo acceder a la cámara (requiere HTTPS y permiso del navegador).</p>');
}

/* ============================ apps del sistema (datos reales) ============================ */
async function systemApp() {
  const w = win({ title: 'Equipo', icon: 'computer', w: 620, h: 460 });
  w.bd.innerHTML = '<div class="cards"><div class="card"><h3>Consultando el servidor…</h3></div></div>';
  try {
    const [info, filesystems] = await Promise.all([api('/api/system/info'), api('/api/system/filesystems')]);
    const memory = info.memory || {};
    const disks = (filesystems.disks || []).filter(d => d.mount === '/' || d.mount.startsWith('/home'));
    const card = (title, iconName, rows) =>
      `<div class="card"><h3>${img(iconName, 18)}${T(title)}</h3><dl>${rows.map(r => `<dt>${T(r[0])}</dt><dd>${T(r[1])}</dd>`).join('')}</dl></div>`;
    w.bd.innerHTML = `<div class="cards">
      ${card('Procesador', 'monitor', [['Modelo', info.cpu_model || '—'], ['Núcleos', info.cpu_cores || '—'], ['Carga', (info.load_average || []).map(v => Number(v).toFixed(2)).join(' · ')]])}
      ${card('Sistema', 'settings', [['Sistema operativo', info.os || '—'], ['Kernel', info.kernel || '—'], ['Arquitectura', info.architecture || '—'], ['Equipo', info.hostname || '—'], ['Tiempo activo', info.uptime_text || '—']])}
      ${card('Memoria', 'server', [['Total', fmtBytes(memory.total_kb)], ['Disponible', fmtBytes(memory.available_kb)]])}
      ${card('Discos', 'drive-hdd', disks.map(d => [d.mount, d.use_percent + ' usado']).concat([['API MKS', 'Activa']]))}
    </div>`;
  } catch (error) {
    w.bd.innerHTML = `<div class="cards"><div class="card"><h3>No se pudo consultar</h3><p>${T(error.message)}</p></div></div>`;
  }
}
async function monitorApp() {
  const w = win({ title: 'Monitor del sistema', icon: 'task-manager', w: 660, h: 480 });
  w.bd.innerHTML = '<div class="cards"><div class="card"><h3>Midiendo el rendimiento real…</h3></div></div>';
  try {
    const [performance, processes, network] = await Promise.all([
      api('/api/system/performance'), api('/api/system/processes'), api('/api/system/network')]);
    const cpu = performance.cpu || {}, memory = performance.memory || {};
    const rows = (processes.processes || []).slice(0, 12).map(p =>
      `<tr><td>${p.pid}</td><td>${T(p.command)}</td><td>${fmtBytes(p.rss_kb)}</td><td>${p.threads}</td></tr>`).join('');
    const nets = (network.interfaces || []).filter(i => i.up).map(i =>
      `<div class="net-row"><span>${T(i.name)}</span><span>↓ ${fmtBytes(i.rx_bytes)}</span><span>↑ ${fmtBytes(i.tx_bytes)}</span></div>`).join('');
    w.bd.innerHTML = `<div class="cards">
      <div class="card"><h3>${img('monitor', 18)}CPU</h3>
        <div class="meter"><span style="width:${Math.min(100, Number(cpu.usage_percent || 0))}%"></span></div>
        <p>${Number(cpu.usage_percent || 0).toFixed(1)}% · ${T(cpu.model || '')} · ${cpu.cores || 0} núcleos</p></div>
      <div class="card"><h3>${img('server', 18)}Memoria</h3>
        <div class="meter"><span style="width:${Math.min(100, Number(memory.use_percent || 0))}%"></span></div>
        <p>${fmtBytes(memory.used_kb)} usados de ${fmtBytes(memory.total_kb)}</p></div>
      <div class="card wide"><h3>${img('settings', 18)}Red</h3>${nets || '<p>Sin tráfico en las interfaces.</p>'}</div>
      <div class="card wide"><h3>${img('task-manager', 18)}Procesos</h3>
        <table class="proc"><thead><tr><th>PID</th><th>Proceso</th><th>Memoria</th><th>Hilos</th></tr></thead><tbody>${rows}</tbody></table></div>
    </div>`;
  } catch (error) {
    w.bd.innerHTML = `<div class="cards"><div class="card"><h3>No se pudo medir</h3><p>${T(error.message)}</p></div></div>`;
  }
}
async function networkApp() {
  const w = win({ title: 'Red', icon: 'router', w: 600, h: 430 });
  w.bd.innerHTML = '<div class="cards"><div class="card"><h3>Consultando interfaces…</h3></div></div>';
  try {
    const data = await api('/api/system/network');
    const addresses = data.addresses || [];
    w.bd.innerHTML = `<div class="cards">` + (data.interfaces || []).map(i => {
      const addr = addresses.filter(a => a.interface === i.name && a.address !== '127.0.0.1')
        .map(a => a.address + '/' + a.prefix).join(', ') || '—';
      return `<div class="card"><h3>${img('router', 18)}${T(i.name)} <em>${i.up ? 'Activa' : 'Sin tráfico'}</em></h3>
        <dl><dt>IPv4</dt><dd>${T(addr)}</dd><dt>Recibido</dt><dd>${fmtBytes(i.rx_bytes)}</dd><dt>Enviado</dt><dd>${fmtBytes(i.tx_bytes)}</dd></dl></div>`;
    }).join('') + `<div class="card wide"><h3>${img('settings', 18)}Resumen</h3><dl>
      <dt>Nombre del equipo</dt><dd>${T(data.hostname || '—')}</dd>
      <dt>Puerta de enlace</dt><dd>${T(data.default_gateway || 'No configurada')}</dd></dl></div></div>`;
  } catch (error) {
    w.bd.innerHTML = `<div class="cards"><div class="card"><h3>No se pudo consultar la red</h3><p>${T(error.message)}</p></div></div>`;
  }
}
async function audioApp() {
  const w = win({ title: 'Volumen', icon: 'volume', w: 460, h: 360 });
  w.bd.innerHTML = '<div class="cards"><div class="card"><h3>Consultando el audio…</h3></div></div>';
  try {
    const data = await api('/api/system/audio');
    if (data.available) {
      w.bd.innerHTML = `<div class="cards"><div class="card"><h3>${img('volume', 18)}Audio disponible</h3>
        <p>${T((data.server && data.server.name) || 'Servidor de audio activo')}</p></div></div>`;
    } else {
      w.bd.innerHTML = `<div class="cards"><div class="card"><h3>${img('volume', 18)}Sin dispositivo de audio</h3>
        <p>${T(data.detail || 'Este servidor no expone salida de audio.')}</p>
        <p>Es el estado real del VPS: la terminal y el explorador siguen disponibles para cualquier trabajo administrativo.</p></div></div>`;
    }
  } catch (error) {
    w.bd.innerHTML = `<div class="cards"><div class="card"><h3>No se pudo consultar el audio</h3><p>${T(error.message)}</p></div></div>`;
  }
}

/* ============================ Papelera real ============================ */
async function trashApp() {
  const w = win({ title: 'Papelera', icon: 'recycle-bin', w: 620, h: 440 });
  w.bd.innerHTML = '<div class="trash-list"><div class="empty">Cargando Papelera…</div></div><div class="np-status"></div>';
  const list = $('.trash-list', w.bd), status = $('.np-status', w.bd);
  const load = async () => {
    try {
      const data = await api('/api/fs/trash');
      const items = Array.isArray(data.items) ? data.items : [];
      if (!items.length) list.innerHTML = '<div class="empty">' + img('recycle-bin', 64) + '<b>La Papelera está vacía</b><span>Los elementos que elimines aparecerán aquí y podrás restaurarlos.</span></div>';
      else list.innerHTML = items.map(it =>
        `<div class="trash-item" data-id="${T(it.id)}">${img(it.is_dir ? 'folder' : ico(it.name || ''), 32)}
          <div class="trash-info"><b>${T(it.name || 'Elemento')}</b><small>${T(it.original_path || 'Ubicación desconocida')}</small></div>
          <button data-op="restore">Restaurar</button><button data-op="delete">Eliminar definitivamente</button></div>`).join('');
      status.textContent = items.length + (items.length === 1 ? ' elemento' : ' elementos') + ' · Papelera real del servidor';
      trashCount = items.length;
      refreshTrashIcon();
    } catch (error) {
      list.innerHTML = `<div class="empty">No se pudo consultar la Papelera: ${T(error.message)}</div>`;
      status.textContent = 'Error de conexión con el servidor';
    }
  };
  list.onclick = async e => {
    const btn = e.target.closest('button[data-op]');
    if (!btn) return;
    const id = btn.closest('.trash-item').dataset.id;
    btn.disabled = true;
    try {
      await post('/api/fs/trash/' + btn.dataset.op, { id });
      await load();
    } catch (error) { alert(error.message); btn.disabled = false; }
  };
  load();
}

/* ============================ Terminal Linux real ============================ */
function terminal(cwd) {
  let socket = null;
  const w = win({ title: 'Terminal', icon: 'terminal', w: 680, h: 420, onclose: () => { try { socket && socket.close(); } catch (_) { } } });
  w.bd.innerHTML = '<div class="term-host"></div><div class="term-status">Conectando…</div>';
  const host = $('.term-host', w.bd), status = $('.term-status', w.bd);
  if (!window.Terminal) { host.innerHTML = '<p style="padding:16px">El componente de terminal no está disponible.</p>'; return; }
  if (!window.FitAddon) { host.innerHTML = '<p style="padding:16px">El complemento de ajuste de la terminal no está disponible.</p>'; return; }
  const term = new window.Terminal({
    fontFamily: 'Consolas, "DejaVu Sans Mono", monospace', fontSize: 13,
    cursorBlink: true, convertEol: true, scrollback: 3000, theme: {
      background: '#0b1620', foreground: '#d7f7d5', cursor: '#66df9a',
      selectionBackground: '#2a4a5e',
    },
  });
  // El addon UMD expone { FitAddon: class }; algunos builds lo exponen como clase directa.
  const FitCtor = window.FitAddon && window.FitAddon.FitAddon ? window.FitAddon.FitAddon : window.FitAddon;
  const fit = typeof FitCtor === 'function' ? new FitCtor() : null;
  if (fit) term.loadAddon(fit);
  term.open(host);
  setTimeout(() => { try { fit && fit.fit(); } catch (_) { } }, 60);

  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  try { socket = new WebSocket(scheme + '://' + location.host + '/terminal/ws'); }
  catch (error) { status.textContent = 'No se pudo abrir la conexión: ' + error.message; return; }
  socket.onopen = () => {
    status.textContent = 'Sesión de ' + MKS.user + ' · ' + (cwd || HOME);
    try { fit && fit.fit(); socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows })); } catch (_) { }
  };
  socket.onmessage = event => {
    let msg; try { msg = JSON.parse(event.data); } catch (_) { return; }
    if (msg.type === 'output') term.write(msg.data);
    else if (msg.type === 'status') status.textContent = msg.message;
    else if (msg.type === 'error') status.textContent = msg.message;
  };
  socket.onclose = () => { status.textContent = 'Terminal cerrada.'; };
  socket.onerror = () => { status.textContent = 'Error de conexión con la terminal.'; };
  term.onData(data => { if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'input', data })); });
}

/* ============================ Panel de control ============================ */
const WP = [
  ['Azul', 'linear-gradient(160deg,#2a6fc0,#8fd0f5 55%,#4cae2e 130%)'],
  ['Atardecer', 'linear-gradient(160deg,#2b1055,#d4506b 60%,#ffb347)'],
  ['Bosque', 'linear-gradient(160deg,#0f3d2e,#3a9d5d 60%,#cfe8a9)'],
  ['Grafito', 'linear-gradient(160deg,#1a202a,#4e5866 70%,#8e99a7)'],
];
const setWP = i => { document.body.style.background = WP[i][1]; try { localStorage.wp = i; } catch (_) { } };
try { setWP(+localStorage.wp || 0); } catch (_) { setWP(0); }

function controlPanel() {
  const w = win({ title: 'Panel de control - Personalización', icon: 'control-panel', w: 520, h: 380 });
  w.bd.innerHTML = `<p style="margin:10px 14px">Elige el fondo de escritorio:</p><div class="wps">` +
    WP.map((x, i) => `<div data-i="${i}" style="background:${x[1]}"><span>${x[0]}</span></div>`).join('') + '</div>' +
    `<div class="np-status">Las preferencias se guardan en este navegador.</div>`;
  w.bd.onclick = e => { const d = e.target.closest('[data-i]'); if (d) setWP(+d.dataset.i); };
}

function userPanel() {
  const w = win({ title: 'Usuarios y sesiones', icon: 'users', w: 520, h: 400 });
  w.bd.innerHTML = '<div class="user-list">Cargando cuentas autorizadas…</div>';
  const list = $('.user-list', w.bd);
  api('/auth/users').then(data => {
    const users = Array.isArray(data.users) ? data.users : [];
    list.innerHTML = users.map(u =>
      `<div class="user-row"><img src="${avatarUrl(u.name)}" alt=""><div><b>${T(u.name)}</b><small>${u.root ? 'root · administrador' : 'cuenta autorizada'}</small></div>
       <select data-avatar-user="${T(u.name)}">${['system/user.svg', 'system/user-admin.svg', 'system/users.svg', 'system/shield.svg', 'system/key.svg', 'system/settings.svg']
        .map(o => `<option value="${o}"${u.avatar === o ? ' selected' : ''}>${o.split('/').pop().replace('.svg', '')}</option>`).join('')}</select></div>`).join('') +
      '<div class="np-status">Las cuentas y sus avatares los autoriza root. Solo las cuentas del grupo administrativo pueden iniciar sesión.</div>';
  }).catch(error => { list.innerHTML = `<div class="empty">${T(error.message)}</div>`; });
  list.onchange = async e => {
    const select = e.target.closest('select[data-avatar-user]');
    if (!select) return;
    try {
      await post('/auth/avatar', { name: select.dataset.avatarUser, icon: select.value });
      MKS.users = await api('/auth/users').then(d => d.users || []);
      const pic = $('#pic'); if (pic) pic.src = avatarUrl(MKS.user);
    } catch (error) { alert('No se pudo guardar el avatar: ' + error.message); }
  };
}

/* ============================ Actualizaciones ============================ */
async function updatesApp() {
  const w = win({ title: 'Actualizaciones', icon: 'download', w: 560, h: 420 });
  w.bd.innerHTML = '<div class="upd">Consultando el servicio de actualizaciones…</div>';
  const box = $('.upd', w.bd);
  const token = () => { try { return sessionStorage.mksTok || ''; } catch (_) { return ''; } };
  const call = async (path, body) => {
    const response = await fetch('/api/update' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Update-Token': token(), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    const data = await response.json().catch(() => ({ error: 'Respuesta inválida' }));
    if (!response.ok) throw new Error(data.error || ('HTTP ' + response.status));
    return data;
  };
  const draw = async () => {
    try {
      const status = await call('/status');
      const pending = status.pending;
      box.innerHTML = `<div class="upd-row"><b>Versión instalada:</b> ${T(status.installed.version || '—')}</div>` +
        (pending ? `<div class="upd-pending"><b>Disponible: ${T(pending.version)}</b>
          <ul>${(pending.notes || []).map(n => `<li>${T(n)}</li>`).join('')}</ul>
          <div class="upd-diff">Agregados: ${pending.diff.added.length} · Modificados: ${pending.diff.modified.length} · Eliminados: ${pending.diff.removed.length}</div>
          <button data-op="install" data-zip="${T(pending.zip)}">Instalar ${T(pending.version)}</button></div>`
          : '<div class="upd-row">No hay actualizaciones pendientes.</div>') +
        '<div class="upd-row"><label>Token de instalación: <input type="password" class="upd-token" placeholder="pega el token"></label></div>' +
        '<div class="upd-row"><button data-op="rollback">Restaurar versión anterior</button><button data-op="refresh">Actualizar estado</button></div>' +
        '<div class="np-status" id="updMsg"></div>';
    } catch (error) { box.innerHTML = `<div class="empty">${T(error.message)}</div>`; }
  };
  w.bd.onclick = async e => {
    const btn = e.target.closest('button[data-op]');
    if (!btn) return;
    const input = $('.upd-token', w.bd);
    if (input && input.value) { try { sessionStorage.mksTok = input.value.trim(); } catch (_) { } }
    const msg = $('#updMsg', w.bd);
    btn.disabled = true;
    try {
      if (btn.dataset.op === 'install') await call('/install', { zip: btn.dataset.zip });
      else if (btn.dataset.op === 'rollback') await call('/rollback', {});
      if (msg) msg.textContent = 'Operación completada.';
      await draw();
    } catch (error) { if (msg) msg.textContent = error.message; }
    btn.disabled = false;
  };
  draw();
}

/* ============================ escritorio ============================ */
const D = $('#desk');
const FIX = [
  ['Equipo', 'computer', () => explorer(HOME)],
  ['Papelera', 'recycle-bin', () => trashApp()],
  ['Terminal', 'terminal', () => terminal()],
  ['Monitor del sistema', 'task-manager', () => monitorApp()],
  ['Panel de control', 'control-panel', () => controlPanel()],
  ['Bloc de notas', 'notepad', () => notepad(HOME + '/Escritorio', null)],
  ['Calculadora', 'calculator', () => calc()],
];
function drawDesk() {
  D.innerHTML = '';
  FIX.forEach(([name, icon, action]) => {
    const e = H('div', 'di', D);
    e.dataset.app = name === 'Papelera' ? 'trash' : name;
    e.innerHTML = img(icon === 'recycle-bin' && trashCount ? 'recycle-bin-full' : icon) + `<div>${name}</div>`;
    e.ondblclick = action;
    e.oncontextmenu = ev => ctx(ev, [['Abrir', action], ['Actualizar', drawDesk]]);
  });
}
D.onclick = e => { const x = e.target.closest('.di'); $$('.di', D).forEach(y => y.classList.toggle('sel', y === x)); };
D.oncontextmenu = e => ctx(e, [['Personalizar', controlPanel], ['Actualizar', drawDesk]]);

/* ============================ pantallas de energía y sesión ============================ */
const OV = $('#ov');
const screen = m => { OV.className = 'off'; OV.innerHTML = `<p>${T(m)}</p>`; OV.style.display = 'flex'; OV.onclick = () => OV.style.display = 'none'; };

function showLogin(message) {
  /* Pantalla de sesion con la misma composicion del paquete de referencia:
     avatar grande, titulo, boton "Iniciar sesion" sobre el degradado radial.
     El selector de cuentas autorizadas por root se integra como una fila
     de avatares con el mismo lenguaje visual. */
  OV.className = 'lg';
  OV.innerHTML = '<img id="loginAvatar" src="' + avatarUrl('') + '" width="96" height="96" alt="">' +
    '<h2 id="loginTitle">Usuario</h2>' +
    '<div class="login-users" id="loginUsers"></div>' +
    '<input id="loginPass" type="password" placeholder="Contraseña" autocomplete="current-password">' +
    '<button id="loginGo">Iniciar sesión</button>' +
    '<div class="login-msg">' + T(message || '') + '</div>';
  OV.style.display = 'flex';
  const usersBox = $('#loginUsers'), pass = $('#loginPass'), msg = $('.login-msg', OV),
        title = $('#loginTitle'), avatar = $('#loginAvatar');
  let selected = '';
  const render = () => {
    usersBox.innerHTML = MKS.users.map(u =>
      '<button type="button" class="login-user' + (u.name === selected ? ' sel' : '') + '" data-u="' + T(u.name) + '">' +
      '<img src="' + avatarUrl(u.name) + '" alt=""><span>' + T(u.name) + '</span>' +
      (u.root ? '<em>root</em>' : '') + '</button>').join('');
    title.textContent = selected || 'Usuario';
    avatar.src = selected ? avatarUrl(selected) : IC['user'];
  };
  usersBox.onclick = e => {
    const button = e.target.closest('[data-u]');
    if (!button) return;
    selected = button.dataset.u;
    render();
    pass.focus();
  };
  render();
  const submit = async () => {
    if (!selected) { msg.textContent = 'Elige una cuenta autorizada por root.'; return; }
    const button = $('#loginGo');
    button.disabled = true;
    msg.textContent = 'Verificando…';
    try {
      const data = await post('/auth/login', { user: selected, password: pass.value });
      MKS.user = data.user || selected;
      OV.style.display = 'none';
      startSession();
    } catch (error) {
      msg.textContent = error.message;
      button.disabled = false;
    }
  };
  $('#loginGo').onclick = submit;
  pass.onkeydown = e => { if (e.key === 'Enter') submit(); };
  setTimeout(() => pass.focus(), 50);
}

async function loadUsers() {
  try {
    const data = await api('/auth/users');
    MKS.users = Array.isArray(data.users) ? data.users : [];
  } catch (_) { MKS.users = []; }
}

function startSession() {
  const pic = $('#pic'), uname = $('#uname');
  if (pic) pic.src = avatarUrl(MKS.user);
  if (uname) uname.textContent = MKS.user || 'Usuario';
  drawDesk();
  refreshTrashIcon();
}

/* ============================ menú de inicio ============================ */
const PIN = [
  ['Explorador', 'computer'], ['Terminal', 'terminal'], ['Bloc de notas', 'notepad'],
  ['Calculadora', 'calculator'], ['Monitor del sistema', 'task-manager'], ['Panel de control', 'control-panel'],
];
const MORE = [
  ['Administrador de tareas', 'task-manager'], ['Calendario', 'calendar'], ['Reloj', 'clock'],
  ['Paint', 'paint'], ['Navegador', 'browser'], ['Correo', 'mail'], ['Chat', 'chat'],
  ['Radio', 'radio'], ['Reproductor', 'music'], ['Cámara', 'camera'],
  ['Equipo', 'computer'], ['Red', 'router'], ['Volumen', 'volume'], ['Papelera', 'recycle-bin'],
  ['Usuarios y sesiones', 'users'], ['Actualizaciones', 'download'],
];
const PLACESMENU = [
  ['Escritorio', 'folder-desktop'], ['Documentos', 'folder-documents'], ['Imágenes', 'folder-pictures'],
  ['Descargas', 'folder-downloads'], ['Inicio', 'folder-user'], ['Equipo', 'computer'],
  ['Red', 'folder-network'], ['Panel de control', 'control-panel'], ['Ayuda y soporte', 'help'],
];
const FLY = [['Cambiar usuario', 'switch-user'], ['Cerrar sesión', 'logout'], ['Bloquear', 'lock'], ['Reiniciar', 'restart'], ['Suspender', 'sleep']];
const LA = {
  'Explorador': () => explorer(HOME), 'Equipo': () => explorer(HOME), 'Terminal': () => terminal(),
  'Bloc de notas': () => notepad(HOME + '/Escritorio', null), 'Calculadora': calc,
  'Monitor del sistema': monitorApp, 'Panel de control': controlPanel, 'Administrador de tareas': tasks,
  'Calendario': calendar, 'Reloj': clockApp, 'Paint': paint, 'Navegador': browser, 'Correo': mail,
  'Chat': chat, 'Radio': radio, 'Reproductor': player, 'Cámara': camera, 'Red': networkApp,
  'Volumen': audioApp, 'Papelera': trashApp, 'Usuarios y sesiones': userPanel, 'Actualizaciones': updatesApp,
  'Escritorio': () => explorer(HOME + '/Escritorio'), 'Documentos': () => explorer(HOME + '/Documentos'),
  'Imágenes': () => explorer(HOME + '/Imágenes'), 'Descargas': () => explorer(HOME + '/Descargas'),
  'Inicio': () => explorer(HOME),
  'Ayuda y soporte': () => alert('MKS Desktop · escritorio Aero Glass sobre Ubuntu Server. Usuarios autorizados por root.'),
};
const PW = {
  'Cambiar usuario': () => switchUser(), 'Cerrar sesión': () => logout(),
  'Bloquear': () => switchUser(), 'Reiniciar': () => location.reload(),
  'Suspender': () => screen('Equipo suspendido. Haz clic para continuar.'),
  'Apagar': () => screen('El equipo se apagó. Haz clic para encenderlo.'),
};
const row = (l, i) => `<div class="it" data-a="${T(l)}"><img src="${IC[i] || ''}"><span>${T(l)}</span></div>`;
let all = false;
function draw() {
  const q = $('#q').value.toLowerCase(), A = [...PIN, ...MORE];
  let h;
  if (q) h = A.filter(x => x[0].toLowerCase().includes(q)).map(x => row(...x)).join('') || '<div class="it">Sin resultados</div>';
  else h = (all ? A : PIN).map(x => row(...x)).join('') + '<div class="sep"></div>' +
    `<div class="it all" data-all="1"><img src="${IC[all ? 'menu-arrow-left' : 'menu-arrow-right']}"><b>${all ? 'Atrás' : 'Todos los programas'}</b></div>`;
  $('#L').innerHTML = h;
}
$('#R').innerHTML = PLACESMENU.map(x => row(...x)).join('');
$('#fly').innerHTML = FLY.map(x => row(...x)).join('');
if ($('#pic')) $('#pic').src = IC.user;
draw();
const M = $('#menu');
const openM = v => {
  M.classList.toggle('open', v); $('#orb').classList.toggle('on', v); $('#fly').classList.remove('open');
  if (v) { $('#q').value = ''; all = false; draw(); $('#q').focus(); }
};
$('#orb').onclick = e => { e.stopPropagation(); CX.style.display = 'none'; openM(!M.classList.contains('open')); };
M.onclick = e => {
  e.stopPropagation();
  const it = e.target.closest('.it');
  if (it && it.dataset.all) { all = !all; draw(); return; }
  if (it) { const a = it.dataset.a; openM(false); (it.closest('#fly') ? PW[a] : LA[a])?.(); }
  if (e.target.id == 'arr') $('#fly').classList.toggle('open');
  if (e.target.id == 'off') { openM(false); PW.Apagar(); }
};
$('#q').oninput = draw;
document.onclick = () => { CX.style.display = 'none'; openM(false); };
document.onkeydown = e => { if (e.key == 'Escape') { CX.style.display = 'none'; openM(false); } };

/* ============================ bandeja del sistema ============================ */
$('#ti').innerHTML = ['wifi', 'volume', 'battery', 'notification'].map(n => img(n, 16)).join('');
$('#ti').onclick = e => {
  const b = e.target.closest('img');
  if (!b) return;
  const src = b.getAttribute('src') || '';
  if (src.includes('volume')) audioApp();
  else if (src.includes('wifi')) networkApp();
};
const clk = () => {
  const d = new Date();
  $('#clk').innerHTML = d.toLocaleTimeString('es-CR', { hour: '2-digit', minute: '2-digit' }) + '<br>' + d.toLocaleDateString('es-CR');
  $('#clk').title = d.toLocaleString('es-CR', { dateStyle: 'full' });
};
clk(); setInterval(clk, 10000);
$('#sd').onclick = () => W.some(x => !x.min) ? W.forEach(x => x.minimize()) : W.forEach(x => x.focus());
$('#clk').onclick = e => { e.stopPropagation(); calendar(); };

/* ============================ sesión: arranque ============================ */
async function logout() {
  try { await post('/auth/logout', {}); } catch (_) { }
  MKS.user = '';
  location.reload();
}
async function switchUser() {
  try { await post('/auth/logout', {}); } catch (_) { }
  location.reload();
}

(async function boot() {
  await loadUsers();
  try {
    const session = await api('/auth/session');
    if (session.authenticated) {
      OV.style.display = 'none';
      if (session.user) MKS.user = session.user;
      startSession();
      return;
    }
  } catch (_) { }
  showLogin();
})();
