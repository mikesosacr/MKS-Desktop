/* Bloc de notas: editor de texto completo (archivos virtuales, buscar/reemplazar, fuente, zoom, imprimir) */
(function () {
const { $, $$, H, esc, icon, fs: FS } = MKS;
const FONTS = ['Consolas', 'Courier New', 'Segoe UI', 'Arial', 'Georgia', 'Times New Roman', 'Verdana', 'monospace'];
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function open(arg) {
  let path = arg?.path || '', saved = '', zoom = 100, wrap = true, bar = true, cfg = { font: 'Consolas', size: 14, ...MKS.data.get('np.font', {}) };
  const w = MKS.win({ title: 'Sin título - Bloc de notas', icon: 'notepad', w: 640, h: 440, beforeClose: askSave });
  w.bd.innerHTML = `<div class="tbar fb" hidden style="gap:6px"><b>Buscar:</b><input class="fq" style="width:130px"><b class="rl">Reemplazar:</b><input class="fr rl" style="width:130px"><label><input type="checkbox" class="fc"> May/min</label><button data-f="n">Siguiente</button><button data-f="p">Anterior</button><button data-f="r" class="rl">Reemplazar</button><button data-f="a" class="rl">Reemplazar todo</button><button data-f="x" style="margin-left:auto">✕</button></div><textarea class="np" spellcheck="false"></textarea>`;
  const ta = $('.np', w.bd), FB = $('.fb', w.bd), FQ = $('.fq', w.bd), FR = $('.fr', w.bd), FC = $('.fc', w.bd);
  const name = () => path ? FS.base(path) : 'Sin título', dirty = () => ta.value != saved;
  const title = () => w.title((dirty() ? '*' : '') + name() + ' - Bloc de notas');
  const style = () => { ta.style.fontFamily = `"${cfg.font}",monospace`; ta.style.fontSize = cfg.size * zoom / 100 + 'px'; ta.style.whiteSpace = wrap ? 'pre-wrap' : 'pre'; ta.style.overflowX = wrap ? 'hidden' : 'auto'; };
  const stat = () => { const v = ta.value, p = ta.selectionStart, ls = v.slice(0, p).split('\n'); w.status('Ln ' + ls.length + ', Col ' + (ls.at(-1).length + 1), v.length + ' caracteres · ' + (v ? v.split('\n').length : 1) + ' líneas', zoom + '%', 'UTF-8'); $('.sbar', w.el).hidden = !bar };
  ta.style.cssText = ''; style(); stat();
  const load = async p => { path = p; saved = ta.value = await FS.text(p); title(); stat(); ta.setSelectionRange(0, 0) };
  const write = p => { FS.write(p, ta.value, FS.mime(p) == 'application/octet-stream' ? 'text/plain' : undefined); path = p; saved = ta.value; title(); MKS.toast('Guardado: ' + FS.base(p)) };
  async function saveAs() { const p = await MKS.pick({ mode: 'save', name: path ? FS.base(path) : 'Sin título.txt', dir: path ? FS.dir(path) : '/Documentos', title: 'Guardar como' }); if (!p) return false; write(FS.ext(p) ? p : p + '.txt'); return true }
  async function save() { if (!path || !FS.exists(path)) return saveAs(); write(path); return true }
  async function askSave() { if (!dirty()) return true; const r = await MKS.dlg({ title: 'Bloc de notas', icon: 'warning', msg: `¿Quieres guardar los cambios en «${name()}»?`, buttons: ['Guardar', 'No guardar', 'Cancelar'] }); if (!r || r.i == 2) return false; if (r.i == 0) return await save(); return true }
  async function newDoc() { if (!await askSave()) return; path = ''; saved = ta.value = ''; title(); stat() }
  async function openDoc() { if (!await askSave()) return; const p = await MKS.pick({ mode: 'open', title: 'Abrir', dir: path ? FS.dir(path) : '/Documentos' }); p && load(p) }
  async function openReal() { if (!await askSave()) return; const [f] = await MKS.pickReal('.txt,.md,.json,.csv,.html,.css,.js,.xml,.log,text/*'); if (f) { path = ''; ta.value = await f.text(); saved = ''; title(); stat(); MKS.toast('Importado: ' + f.name + ' (usa Guardar para conservarlo)') } }
  function printDoc() { const f = H('iframe', '', document.body); f.style.cssText = 'position:fixed;width:0;height:0;border:0'; f.srcdoc = `<pre style="font:12pt ${cfg.font},monospace;white-space:pre-wrap">${esc(ta.value)}</pre>`; f.onload = () => { f.contentWindow.print(); setTimeout(() => f.remove(), 2000) } }
  /* buscar / reemplazar */
  const showFind = rep => { FB.hidden = false; $$('.rl', FB).forEach(x => x.style.display = rep ? '' : 'none'); const s = ta.value.slice(ta.selectionStart, ta.selectionEnd); if (s && !s.includes('\n')) FQ.value = s; FQ.focus(); FQ.select() };
  const find = dir => {
    const t = FQ.value; if (!t) return showFind(false); const cs = FC.checked, v = cs ? ta.value : ta.value.toLowerCase(), n = cs ? t : t.toLowerCase(); let i;
    if (dir > 0) { i = v.indexOf(n, ta.selectionEnd); if (i < 0) i = v.indexOf(n) } else { i = ta.selectionStart > 0 ? v.lastIndexOf(n, ta.selectionStart - 1) : -1; if (i < 0) i = v.lastIndexOf(n) }
    if (i < 0) { MKS.toast('No se encontró «' + t + '»'); return false } ta.focus(); ta.setSelectionRange(i, i + n.length); stat(); return true;
  };
  const repl = () => { const t = FQ.value, s = ta.value.slice(ta.selectionStart, ta.selectionEnd); if (t && (FC.checked ? s == t : s.toLowerCase() == t.toLowerCase())) { ta.setRangeText(FR.value, ta.selectionStart, ta.selectionEnd, 'end'); title() } find(1) };
  const replAll = () => { const t = FQ.value; if (!t) return; let c = 0; ta.value = ta.value.replace(new RegExp(reEsc(t), FC.checked ? 'g' : 'gi'), () => (c++, FR.value)); title(); stat(); MKS.toast(c + ' reemplazo(s)') };
  FB.onclick = e => { const k = e.target.dataset.f; if (!k) return; ({ n: () => find(1), p: () => find(-1), r: repl, a: replAll, x: () => { FB.hidden = true; ta.focus() } })[k]() };
  FQ.onkeydown = e => { if (e.key == 'Enter') { e.preventDefault(); find(e.shiftKey ? -1 : 1) } if (e.key == 'Escape') { FB.hidden = true; ta.focus() } };
  async function goLine() { const n = parseInt(await MKS.prompt('Número de línea:', '1', 'Ir a la línea')); if (!n) return; const ls = ta.value.split('\n'); const l = Math.max(1, Math.min(n, ls.length)); const pos = ls.slice(0, l - 1).join('\n').length + (l > 1 ? 1 : 0); ta.focus(); ta.setSelectionRange(pos, pos); stat() }
  const ex = c => { ta.focus(); document.execCommand(c) };
  const paste = async () => { ta.focus(); try { const t = await navigator.clipboard.readText(); ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); title(); stat() } catch (e) { MKS.toast('El navegador bloqueó el portapapeles. Usa Ctrl+V.') } };
  const stamp = () => { ta.focus(); document.execCommand('insertText', false, new Date().toLocaleString('es-CR')) };
  const caseSel = f => { const a = ta.selectionStart, b = ta.selectionEnd; if (a == b) return; ta.setRangeText(f(ta.value.slice(a, b)), a, b, 'select'); title() };
  const setZoom = z => { zoom = Math.max(30, Math.min(500, z)); style(); stat() };
  function fontDlg() {
    const m = MKS.modal({ title: 'Fuente', icon: 'notepad', w: 340, cancel: null });
    m.body.innerHTML = `<p>Tipo de letra:<br><select class="ff" style="width:100%;padding:3px">${FONTS.map(f => `<option${f == cfg.font ? ' selected' : ''}>${f}</option>`).join('')}</select></p><p>Tamaño (px):<br><input class="fs" type="number" min="8" max="72" value="${cfg.size}" style="width:80px;padding:3px"></p><p class="fp" style="border:1px solid #ccc;padding:8px;margin:0">AaBbYyZz 0123 ñáéíóú</p>`;
    const prev = () => { const p = $('.fp', m.body); p.style.fontFamily = `"${$('.ff', m.body).value}"`; p.style.fontSize = $('.fs', m.body).value + 'px' }; prev(); m.body.oninput = prev;
    const ok = H('button', 'dflt', m.foot, 'Aceptar'), no = H('button', '', m.foot, 'Cancelar');
    ok.onclick = () => { cfg = { font: $('.ff', m.body).value, size: Math.max(8, +$('.fs', m.body).value || 14) }; MKS.data.set('np.font', cfg); style(); m.close() }; no.onclick = () => m.close();
  }
  w.menu([
    ['Archivo', [['Nuevo', 'Alt+N', newDoc], ['Abrir…', 'Ctrl+O', openDoc], ['Abrir desde mi equipo…', '', openReal], '-', ['Guardar', 'Ctrl+S', save], ['Guardar como…', 'Ctrl+Mayús+S', saveAs], ['Descargar a mi equipo', '', () => MKS.download(name().includes('.') ? name() : name() + '.txt', ta.value)], '-', ['Imprimir…', 'Ctrl+P', printDoc], '-', ['Salir', '', () => w.close()]]],
    ['Edición', [['Deshacer', 'Ctrl+Z', () => ex('undo')], ['Rehacer', 'Ctrl+Y', () => ex('redo')], '-', ['Cortar', 'Ctrl+X', () => ex('cut')], ['Copiar', 'Ctrl+C', () => ex('copy')], ['Pegar', 'Ctrl+V', paste], ['Eliminar', 'Supr', () => ex('delete')], '-', ['Buscar…', 'Ctrl+F', () => showFind(false)], ['Buscar siguiente', 'F3', () => find(1)], ['Buscar anterior', 'Mayús+F3', () => find(-1)], ['Reemplazar…', 'Ctrl+H', () => showFind(true)], ['Ir a la línea…', 'Ctrl+G', goLine], '-', ['Seleccionar todo', 'Ctrl+A', () => { ta.focus(); ta.select() }], ['Hora y fecha', 'F5', stamp]]],
    ['Formato', [['Ajuste de línea', '', () => { wrap = !wrap; style() }, () => ({ check: wrap })], ['Fuente…', '', fontDlg], '-', ['A MAYÚSCULAS', '', () => caseSel(s => s.toUpperCase())], ['a minúsculas', '', () => caseSel(s => s.toLowerCase())], ['Ordenar líneas seleccionadas (A-Z)', '', () => caseSel(s => s.split('\n').sort((a, b) => a.localeCompare(b, 'es')).join('\n'))]]],
    ['Ver', [['Acercar', 'Ctrl+Rueda ↑', () => setZoom(zoom + 10)], ['Alejar', 'Ctrl+Rueda ↓', () => setZoom(zoom - 10)], ['Restaurar zoom', '', () => setZoom(100)], '-', ['Barra de estado', '', () => { bar = !bar; stat() }, () => ({ check: bar })]]],
    ['Ayuda', [['Manual de MKS Desktop', '', () => MKS.launch('help')], ['Acerca del Bloc de notas', '', () => MKS.alert('Bloc de notas de MKS Desktop.\nEdita archivos de texto del sistema de archivos virtual.\nLos documentos se guardan en este navegador (IndexedDB).')]]]
  ]);
  w.keys({ 'ctrl+s': save, 'ctrl+shift+s': saveAs, 'ctrl+o': openDoc, 'alt+n': newDoc, 'ctrl+p': printDoc, 'ctrl+f': () => showFind(false), 'ctrl+h': () => showFind(true), 'ctrl+g': goLine, 'f3': () => find(1), 'shift+f3': () => find(-1), 'f5': stamp });
  ta.oninput = () => { title(); stat() }; ['keyup', 'click', 'select'].forEach(ev => ta.addEventListener(ev, stat));
  ta.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); setZoom(zoom + (e.deltaY < 0 ? 10 : -10)) } }, { passive: false });
  ta.addEventListener('keydown', e => { if (e.key == 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '\t') } });
  w.bd.ondragover = e => e.preventDefault();
  w.bd.ondrop = async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && await askSave()) { path = ''; ta.value = await f.text(); saved = ''; title(); stat() } };
  w.onarg = a => a.path && load(a.path);
  if (path && FS.exists(path)) load(path); else { path = ''; title() }
  ta.focus(); return w;
}
MKS.app({ id: 'notepad', name: 'Bloc de notas', icon: 'notepad', pin: 3, desktop: 4, cat: 'Accesorios', file: true, ext: ['txt', 'md', 'log', 'csv', 'json', 'xml', 'ini', 'cfg', 'yml', 'yaml', 'js', 'css', 'py', 'php', 'sql', 'sh', 'bat', 'ts', 'm3u'], open });
})();
