/* Paint: lienzo con herramientas de dibujo, relleno, formas, texto, deshacer/rehacer, filtros y guardado PNG/JPG */
(function () {
const { $, $$, H, esc, icon, fs: FS } = MKS;
const TOOLS = [['pencil', 'Lápiz', '✏️'], ['brush', 'Pincel suave', '🖌️'], ['spray', 'Aerosol', '💨'], ['eraser', 'Borrador', '🧽'], ['line', 'Línea', '╱'], ['rect', 'Rectángulo', '▭'], ['ellipse', 'Elipse', '◯'], ['fill', 'Relleno', '🪣'], ['pick', 'Cuentagotas', '💧'], ['text', 'Texto', 'A']];
const PAL = ['#000000', '#7f7f7f', '#880015', '#ed1c24', '#ff7f27', '#fff200', '#22b14c', '#00a2e8', '#3f48cc', '#a349a4', '#ffffff', '#c3c3c3', '#b97a57', '#ffaec9', '#ffc90e', '#efe4b0', '#b5e61d', '#99d9ea', '#7092be', '#c8bfe7'];
function open(arg) {
  let tool = 'pencil', c1 = '#000000', c2 = '#ffffff', size = 4, fill = false, zoom = 1, path = '', dirty = false, undo = [], redo = [], drag = null, snap = null;
  const w = MKS.win({ title: 'Sin título - Paint', icon: 'paint', w: 880, h: 610, beforeClose: askSave });
  w.bd.innerHTML = `<div class="pnt"><div class="ptools"></div><div class="pwrap"><canvas class="pcv"></canvas></div></div><div class="tbar pfoot"><span class="pal"></span><label>Color <input type="color" class="pc1" value="#000000"></label><label>Fondo <input type="color" class="pc2" value="#ffffff"></label><label>Grosor <input type="range" class="psz" min="1" max="60" value="4" style="width:100px"> <b class="pszv">4</b></label><label><input type="checkbox" class="pfl"> Rellenar formas</label></div>`;
  const cv = $('.pcv', w.bd), g = cv.getContext('2d', { willReadFrequently: true }), TL = $('.ptools', w.bd), WR = $('.pwrap', w.bd);
  const name = () => path ? FS.base(path) : 'Sin título', title = () => w.title((dirty ? '*' : '') + name() + ' - Paint');
  const stat = (x, y) => w.status(x == null ? '' : `${x}, ${y} px`, `${cv.width} × ${cv.height} px`, `Zoom ${Math.round(zoom * 100)}%`, TOOLS.find(t => t[0] == tool)[1]);
  TL.innerHTML = TOOLS.map(t => `<button data-t="${t[0]}" title="${t[1]}">${t[2]}</button>`).join('');
  const setTool = t => { tool = t; $$('button', TL).forEach(b => b.classList.toggle('on', b.dataset.t == t)); cv.style.cursor = t == 'pick' ? 'copy' : t == 'text' ? 'text' : 'crosshair'; stat() };
  $('.pal', w.bd).innerHTML = PAL.map(c => `<i data-c="${c}" style="background:${c}" title="${c}"></i>`).join('');
  const setC = (n, c) => { if (n == 1) { c1 = c; $('.pc1', w.bd).value = c } else { c2 = c; $('.pc2', w.bd).value = c } };
  const resize = (W, Hh, keep) => { const d = keep && cv.width ? g.getImageData(0, 0, cv.width, cv.height) : null; cv.width = W; cv.height = Hh; g.fillStyle = '#fff'; g.fillRect(0, 0, W, Hh); if (d) g.putImageData(d, 0, 0); applyZoom() };
  const applyZoom = () => { cv.style.width = cv.width * zoom + 'px'; cv.style.height = cv.height * zoom + 'px'; stat() };
  const push = () => { undo.push(g.getImageData(0, 0, cv.width, cv.height)); if (undo.length > 30) undo.shift(); redo = []; dirty = true; title() };
  const doUndo = () => { if (!undo.length) return; redo.push(g.getImageData(0, 0, cv.width, cv.height)); const d = undo.pop(); cv.width = d.width; cv.height = d.height; g.putImageData(d, 0, 0); applyZoom(); dirty = true; title() };
  const doRedo = () => { if (!redo.length) return; undo.push(g.getImageData(0, 0, cv.width, cv.height)); const d = redo.pop(); cv.width = d.width; cv.height = d.height; g.putImageData(d, 0, 0); applyZoom(); dirty = true; title() };
  const pos = e => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / zoom), Math.floor((e.clientY - r.top) / zoom)] };
  const hex = (r, gg, b) => '#' + [r, gg, b].map(v => v.toString(16).padStart(2, '0')).join('');
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function floodFill(x, y, color) {
    const d = g.getImageData(0, 0, cv.width, cv.height), a = d.data, W = cv.width, Hh = cv.height; if (x < 0 || y < 0 || x >= W || y >= Hh) return;
    const i0 = (y * W + x) * 4, t = [a[i0], a[i0 + 1], a[i0 + 2], a[i0 + 3]], n = rgb(color);
    if (Math.abs(t[0] - n[0]) + Math.abs(t[1] - n[1]) + Math.abs(t[2] - n[2]) < 6 && t[3] == 255) return;
    const near = i => Math.abs(a[i] - t[0]) + Math.abs(a[i + 1] - t[1]) + Math.abs(a[i + 2] - t[2]) + Math.abs(a[i + 3] - t[3]) < 40, st = [[x, y]];
    while (st.length) { let [px, py] = st.pop(); let i = (py * W + px) * 4; while (py >= 0 && near(i)) { py--; i -= W * 4 } py++; i += W * 4; let l = false, r = false; while (py < Hh && near(i)) { a[i] = n[0]; a[i + 1] = n[1]; a[i + 2] = n[2]; a[i + 3] = 255; if (px > 0) { if (near(i - 4)) { if (!l) { st.push([px - 1, py]); l = true } } else l = false } if (px < W - 1) { if (near(i + 4)) { if (!r) { st.push([px + 1, py]); r = true } } else r = false } py++; i += W * 4 } }
    g.putImageData(d, 0, 0);
  }
  const stroke = (x0, y0, x1, y1, col) => {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = col; g.lineWidth = tool == 'eraser' ? size * 2 : size; g.globalAlpha = 1; g.shadowBlur = 0;
    if (tool == 'brush') { g.shadowBlur = size; g.shadowColor = col; g.globalAlpha = .7 }
    if (tool == 'spray') { const n = size * 2; for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, r = Math.random() * size * 2; g.fillRect(x1 + Math.cos(a) * r, y1 + Math.sin(a) * r, 1, 1) } return }
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 + .01, y1 + .01); g.stroke(); g.globalAlpha = 1; g.shadowBlur = 0;
  };
  const shape = (x0, y0, x1, y1, col, bg) => {
    g.lineWidth = size; g.strokeStyle = col; g.fillStyle = bg; g.lineCap = 'round'; g.beginPath();
    if (tool == 'line') { g.moveTo(x0, y0); g.lineTo(x1, y1) } else if (tool == 'rect') g.rect(x0, y0, x1 - x0, y1 - y0); else g.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, 6.283);
    if (fill && tool != 'line') g.fill(); g.stroke();
  };
  cv.onpointerdown = async e => {
    if (e.button > 2) return; const [x, y] = pos(e), col = e.button == 2 ? c2 : c1, bg = e.button == 2 ? c1 : c2; e.preventDefault();
    if (tool == 'pick') { const p = g.getImageData(x, y, 1, 1).data; setC(e.button == 2 ? 2 : 1, hex(p[0], p[1], p[2])); return }
    if (tool == 'text') { const t = await MKS.prompt('Texto a escribir:', '', 'Texto'); if (t) { push(); g.fillStyle = col; g.font = `${Math.max(12, size * 4)}px "Segoe UI",Arial`; g.textBaseline = 'top'; g.fillText(t, x, y) } return }
    push(); if (tool == 'fill') { floodFill(x, y, col); return }
    cv.setPointerCapture(e.pointerId); drag = { x0: x, y0: y, px: x, py: y, col: tool == 'eraser' ? '#ffffff' : col, bg };
    if (['line', 'rect', 'ellipse'].includes(tool)) snap = g.getImageData(0, 0, cv.width, cv.height); else stroke(x, y, x, y, drag.col);
  };
  cv.onpointermove = e => {
    const [x, y] = pos(e); stat(x, y); if (!drag) return;
    if (snap) { g.putImageData(snap, 0, 0); shape(drag.x0, drag.y0, x, y, drag.col, drag.bg) } else { stroke(drag.px, drag.py, x, y, drag.col); drag.px = x; drag.py = y }
  };
  cv.onpointerup = () => { drag = snap = null };
  cv.oncontextmenu = e => e.preventDefault();
  async function askSave() { if (!dirty) return true; const r = await MKS.dlg({ title: 'Paint', icon: 'warning', msg: `¿Quieres guardar los cambios en «${name()}»?`, buttons: ['Guardar', 'No guardar', 'Cancelar'] }); if (!r || r.i == 2) return false; return r.i == 0 ? await save() : true }
  const blob = t => new Promise(r => cv.toBlob(r, t, .92));
  async function write(p) { const jpg = /\.jpe?g$/i.test(p), b = await blob(jpg ? 'image/jpeg' : 'image/png'); FS.write(p, b, b.type); path = p; dirty = false; title(); MKS.toast('Imagen guardada: ' + FS.base(p)) }
  async function saveAs() { const p = await MKS.pick({ mode: 'save', title: 'Guardar imagen', name: path ? FS.base(path) : 'Dibujo.png', dir: path ? FS.dir(path) : '/Imágenes', exts: ['png', 'jpg', 'jpeg'] }); if (!p) return false; await write(p); return true }
  async function save() { return path && FS.exists(path) ? (await write(path), true) : saveAs() }
  async function newDoc() { if (!await askSave()) return; const m = await MKS.prompt('Tamaño del lienzo (ancho x alto):', `${cv.width}x${cv.height}`, 'Nueva imagen'); if (!m) return; const [a, b] = m.toLowerCase().split('x').map(n => Math.max(16, Math.min(4000, parseInt(n) || 0))); if (!a || !b) return; path = ''; undo = []; redo = []; resize(a, b); dirty = false; title() }
  async function loadImg(src, p) { const im = new Image(); await new Promise((r, j) => { im.onload = r; im.onerror = j; im.src = src }).catch(() => MKS.alert('No se pudo abrir la imagen.')); if (!im.width) return; push(); resize(im.naturalWidth, im.naturalHeight); g.drawImage(im, 0, 0); path = p || ''; undo = []; redo = []; dirty = false; title() }
  async function openDoc() { if (!await askSave()) return; const p = await MKS.pick({ mode: 'open', title: 'Abrir imagen', dir: '/Imágenes', exts: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'] }); p && loadImg(FS.url(p), p) }
  async function openReal() { if (!await askSave()) return; const [f] = await MKS.pickReal('image/*'); f && loadImg(URL.createObjectURL(f), '') }
  const pixels = fn => { push(); const d = g.getImageData(0, 0, cv.width, cv.height); fn(d.data); g.putImageData(d, 0, 0) };
  const transform = fn => { push(); const t = H('canvas'), tg = t.getContext('2d'); fn(tg, t); cv.width = t.width; cv.height = t.height; g.drawImage(t, 0, 0); applyZoom() };
  const src = () => { const c = H('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c };
  const rot = () => { const s = src(); transform((tg, t) => { t.width = s.height; t.height = s.width; tg.translate(t.width, 0); tg.rotate(Math.PI / 2); tg.drawImage(s, 0, 0) }) };
  const flip = h => { const s = src(); transform((tg, t) => { t.width = s.width; t.height = s.height; h ? (tg.translate(t.width, 0), tg.scale(-1, 1)) : (tg.translate(0, t.height), tg.scale(1, -1)); tg.drawImage(s, 0, 0) }) };
  async function canvasSize() { const m = await MKS.prompt('Nuevo tamaño del lienzo (ancho x alto). El dibujo se conserva:', `${cv.width}x${cv.height}`, 'Tamaño del lienzo'); if (!m) return; const [a, b] = m.toLowerCase().split('x').map(n => Math.max(16, Math.min(4000, parseInt(n) || 0))); if (a && b) { push(); resize(a, b, true) } }
  const setZoom = z => { zoom = Math.max(.1, Math.min(8, z)); applyZoom() };
  w.menu([['Archivo', [['Nuevo…', 'Alt+N', newDoc], ['Abrir…', 'Ctrl+O', openDoc], ['Abrir desde mi equipo…', '', openReal], '-', ['Guardar', 'Ctrl+S', save], ['Guardar como…', 'Ctrl+Mayús+S', saveAs], ['Descargar PNG a mi equipo', '', async () => MKS.download((path ? FS.base(path).replace(/\.\w+$/, '') : 'dibujo') + '.png', await blob('image/png'))], '-', ['Establecer como fondo de escritorio', '', async () => { if (!path || dirty) await save(); path && MKS.setSet('wallPath', path) }], '-', ['Salir', '', () => w.close()]]],
  ['Edición', [['Deshacer', 'Ctrl+Z', doUndo, () => ({ off: !undo.length })], ['Rehacer', 'Ctrl+Y', doRedo, () => ({ off: !redo.length })], '-', ['Borrar todo', 'Supr', () => { push(); g.fillStyle = c2; g.fillRect(0, 0, cv.width, cv.height) }], ['Copiar imagen', 'Ctrl+C', async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': await blob('image/png') })]); MKS.toast('Imagen copiada') } catch (e) { MKS.toast('El navegador bloqueó el portapapeles') } }]]],
  ['Imagen', [['Rotar 90° a la derecha', '', rot], ['Voltear horizontalmente', '', () => flip(true)], ['Voltear verticalmente', '', () => flip(false)], '-', ['Invertir colores', '', () => pixels(a => { for (let i = 0; i < a.length; i += 4) { a[i] = 255 - a[i]; a[i + 1] = 255 - a[i + 1]; a[i + 2] = 255 - a[i + 2] } })], ['Escala de grises', '', () => pixels(a => { for (let i = 0; i < a.length; i += 4) { const v = .3 * a[i] + .59 * a[i + 1] + .11 * a[i + 2]; a[i] = a[i + 1] = a[i + 2] = v } })], ['Sepia', '', () => pixels(a => { for (let i = 0; i < a.length; i += 4) { const r = a[i], gg = a[i + 1], b = a[i + 2]; a[i] = Math.min(255, .393 * r + .769 * gg + .189 * b); a[i + 1] = Math.min(255, .349 * r + .686 * gg + .168 * b); a[i + 2] = Math.min(255, .272 * r + .534 * gg + .131 * b) } })], '-', ['Tamaño del lienzo…', '', canvasSize]]],
  ['Ver', [['Acercar', 'Ctrl+Rueda ↑', () => setZoom(zoom * 1.25)], ['Alejar', 'Ctrl+Rueda ↓', () => setZoom(zoom / 1.25)], ['100%', '', () => setZoom(1)]]],
  ['Ayuda', [['Cómo dibujar', '', () => MKS.alert('Clic izquierdo dibuja con el color principal; clic derecho usa el color de fondo.\nCuentagotas: toma un color del dibujo.\nRelleno: pinta una zona de un solo color.\nEn formas puedes activar «Rellenar formas».')]]]]);
  w.keys({ 'ctrl+z': doUndo, 'ctrl+y': doRedo, 'ctrl+s': save, 'ctrl+shift+s': saveAs, 'ctrl+o': openDoc, 'alt+n': newDoc, 'delete': () => { push(); g.fillStyle = c2; g.fillRect(0, 0, cv.width, cv.height) } });
  WR.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)) } }, { passive: false });
  w.bd.onclick = e => { const t = e.target.closest('[data-t]'); if (t) setTool(t.dataset.t); const c = e.target.closest('[data-c]'); if (c) setC(1, c.dataset.c) };
  w.bd.oncontextmenu = e => { const c = e.target.closest('[data-c]'); if (c) { e.preventDefault(); setC(2, c.dataset.c) } };
  w.bd.oninput = e => { if (e.target.classList.contains('pc1')) c1 = e.target.value; if (e.target.classList.contains('pc2')) c2 = e.target.value; if (e.target.classList.contains('psz')) { size = +e.target.value; $('.pszv', w.bd).textContent = size } if (e.target.classList.contains('pfl')) fill = e.target.checked };
  w.onarg = a => a.path && loadImg(FS.url(a.path), a.path);
  resize(720, 440); setTool('pencil'); title(); dirty = false; title();
  if (arg?.path && FS.exists(arg.path)) loadImg(FS.url(arg.path), arg.path); return w;
}
MKS.app({ id: 'paint', name: 'Paint', icon: 'paint', pin: 5, desktop: 6, cat: 'Accesorios', file: true, ext: [], open });
})();
