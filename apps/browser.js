/* MKS Browser: navegador con pestañas, menús, marcadores, historial, zoom, búsqueda y páginas internas (mks://) */
(function () {
const { $, $$, H, esc, icon, fs: FS } = MKS;
const ENG = { wiki: { n: 'Wikipedia', u: 'https://es.wikipedia.org/w/index.php?search=%s' }, osm: { n: 'OpenStreetMap', u: 'https://www.openstreetmap.org/search?query=%s' }, ddg: { n: 'DuckDuckGo (se abre en pestaña real)', u: 'https://duckduckgo.com/?q=%s', real: 1 }, google: { n: 'Google (se abre en pestaña real)', u: 'https://www.google.com/search?q=%s', real: 1 }, bing: { n: 'Bing (se abre en pestaña real)', u: 'https://www.bing.com/search?q=%s', real: 1 } };
const CFG0 = { engine: 'wiki', home: 'mks://home', proxy: '', trust: false, bar: true };
const SB_INT = 'allow-scripts allow-same-origin', SB_EXT = 'allow-scripts allow-forms allow-popups allow-same-origin allow-downloads allow-modals allow-popups-to-escape-sandbox', SB_LOC = 'allow-scripts allow-forms allow-popups allow-modals allow-downloads';
const store = { cfg: () => ({ ...CFG0, ...MKS.data.get('br.cfg', {}) }), bm: () => MKS.data.get('br.bm', [{ t: 'Wikipedia', u: 'https://es.wikipedia.org/' }, { t: 'OpenStreetMap', u: 'https://www.openstreetmap.org/' }, { t: 'MDN Web Docs', u: 'https://developer.mozilla.org/es/' }]), hist: () => MKS.data.get('br.hist', []) };
const isInt = u => u.startsWith('mks://'), isLoc = u => u.startsWith('file://'), host = u => { try { return new URL(u).hostname } catch (e) { return u } };
const resolve = (dir, u) => { u = decodeURIComponent(u); const parts = u.startsWith('/') ? [] : FS.parts(dir); u.split('/').forEach(s => { if (s == '..') parts.pop(); else if (s && s != '.') parts.push(s) }); return '/' + parts.join('/') };
const rewrite = (html, dir) => html.replace(/(<(?:img|script|source|video|audio|link)\b[^>]*?\s(?:src|href)\s*=\s*)(["'])([^"']+)\2/gi, (m, pre, q, u) => { if (/^(?:[a-z]+:|#|\/\/)/i.test(u)) return m; const p = resolve(dir, u.split(/[?#]/)[0]); return FS.exists(p) && FS.get(p).k == 'f' ? pre + q + FS.url(p) + q : m });

/* ---------- páginas internas ---------- */
const shell = (title, body, js = '') => `<!doctype html><meta charset=utf-8><title>${esc(title)}</title><style>body{font:14px "Segoe UI",Arial,sans-serif;margin:0;padding:28px 40px;background:#f4f7fb;color:#1a2430}h1{font-weight:400;font-size:28px;display:flex;align-items:center;gap:12px;margin:0 0 18px}h1 img{width:44px}a{color:#1b66b3;cursor:pointer}table{border-collapse:collapse;width:100%;max-width:900px;background:#fff}td,th{padding:6px 10px;border-bottom:1px solid #e1e8f0;text-align:left;vertical-align:top}input,select{padding:6px 8px;border:1px solid #9aa8ba;border-radius:4px;font:inherit}button{padding:6px 14px;border:1px solid #8a97a8;border-radius:4px;background:linear-gradient(#fff,#dfe6ee);cursor:pointer;font:inherit}.tiles{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}.tile{width:130px;padding:14px 8px;text-align:center;background:#fff;border:1px solid #d3dce8;border-radius:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tile:hover{border-color:#3c8fd6;box-shadow:0 2px 8px #3c8fd655}small{color:#667}kbd{background:#fff;border:1px solid #bbb;border-radius:3px;padding:1px 5px}</style>${body}<script>var post=function(c,a){parent.postMessage({mksb:1,cmd:c,arg:a},'*')};document.addEventListener('click',function(e){var a=e.target.closest('[data-u]');if(a){e.preventDefault();post('go',a.dataset.u)}var b=e.target.closest('[data-c]');if(b){post(b.dataset.c,b.dataset.a)}});${js}<\/script>`;
const PAGES = {
  home: () => { const c = store.cfg(), b = store.bm().slice(0, 12); return shell('Página de inicio', `<div style="max-width:760px;margin:30px auto;text-align:center"><h1 style="justify-content:center"><img src="svg/network/browser.svg"> MKS Browser</h1><form id=f><input id=q style="width:70%;padding:10px 14px;font-size:16px" placeholder="Buscar en ${esc(ENG[c.engine].n.split(' (')[0])} o escribir una dirección" autofocus> <button style="padding:10px 18px">Ir</button></form><div class=tiles style="justify-content:center">${b.map(x => `<a class=tile data-u="${esc(x.u)}"><img src="svg/actions/favorite.svg" width=32><br>${esc(x.t)}</a>`).join('')}<a class=tile data-u="file:///Documentos"><img src="svg/folders/folder-documents.svg" width=32><br>Mis archivos</a><a class=tile data-u="mks://about"><img src="svg/actions/help.svg" width=32><br>Ayuda</a></div></div>`, `document.getElementById('f').onsubmit=function(e){e.preventDefault();post('go',document.getElementById('q').value)}`) },
  bookmarks: () => { const b = store.bm(); return shell('Marcadores', `<h1><img src="svg/actions/favorite.svg"> Marcadores</h1><p><button data-c=bm-export>Exportar</button> <button data-c=bm-import>Importar</button></p><table>${b.map((x, i) => `<tr><td><a data-u="${esc(x.u)}">${esc(x.t)}</a><br><small>${esc(x.u)}</small></td><td style="width:140px"><button data-c=bm-ren data-a=${i}>Renombrar</button> <button data-c=bm-del data-a=${i}>Quitar</button></td></tr>`).join('') || '<tr><td>No hay marcadores. Usa la estrella de la barra de direcciones.</td></tr>'}</table>`) },
  history: () => { const h = store.hist(); return shell('Historial', `<h1><img src="svg/system/clock.svg"> Historial</h1><p><input id=s placeholder="Buscar en el historial" style="width:300px"> <button data-c=hist-clear>Borrar historial</button></p><table id=t>${h.map((x, i) => `<tr><td style="width:150px"><small>${MKS.fmtDate(x.d)}</small></td><td><a data-u="${esc(x.u)}">${esc(x.t || x.u)}</a><br><small>${esc(x.u)}</small></td><td style="width:60px"><button data-c=hist-del data-a=${i}>✕</button></td></tr>`).join('') || '<tr><td>Todavía no hay historial.</td></tr>'}</table>`, `document.getElementById('s').oninput=function(){var q=this.value.toLowerCase();[].forEach.call(document.querySelectorAll('#t tr'),function(r){r.style.display=r.textContent.toLowerCase().indexOf(q)<0?'none':''})}`) },
  settings: () => { const c = store.cfg(); return shell('Configuración', `<h1><img src="svg/system/settings.svg"> Configuración de MKS Browser</h1><table><tr><td>Buscador predeterminado</td><td><select id=e>${Object.entries(ENG).map(([k, v]) => `<option value=${k}${k == c.engine ? ' selected' : ''}>${esc(v.n)}</option>`).join('')}</select></td></tr><tr><td>Página de inicio</td><td><input id=h value="${esc(c.home)}" style="width:100%"></td></tr><tr><td>Proxy para sitios externos<br><small>Prefijo, p. ej. https://mi-vps.com/proxy?url= (la dirección se agrega codificada). Déjalo vacío para no usar proxy.</small></td><td><input id=p value="${esc(c.proxy)}" style="width:100%"></td></tr><tr><td>Páginas locales de confianza<br><small>Permite que tus archivos .html usen localStorage y acceso completo. Actívalo solo con páginas tuyas.</small></td><td><input type=checkbox id=t${c.trust ? ' checked' : ''}></td></tr><tr><td>Datos</td><td><button data-c=hist-clear>Borrar historial</button> <button data-c=bm-clear>Borrar marcadores</button></td></tr></table><p><button id=g>Guardar configuración</button></p>`, `document.getElementById('g').onclick=function(){post('cfg',{engine:e.value,home:h.value||'mks://home',proxy:p.value.trim(),trust:t.checked})}`) },
  about: () => shell('Acerca de MKS Browser', `<h1><img src="svg/network/browser.svg"> MKS Browser</h1><p>Navegador de MKS Desktop con pestañas, marcadores, historial, zoom y buscador.</p><h3>Qué debes saber</h3><p>Los sitios web se muestran dentro de un marco (iframe). Muchos sitios (Google, YouTube, bancos…) prohíben mostrarse así; en ese caso usa <b>Herramientas ▸ Abrir en el navegador real</b> o configura un proxy propio en <a data-u="mks://settings">Configuración</a>.</p><h3>Atajos</h3><table><tr><td><kbd>Alt</kbd>+<kbd>T</kbd></td><td>Nueva pestaña</td></tr><tr><td><kbd>Alt</kbd>+<kbd>W</kbd></td><td>Cerrar pestaña</td></tr><tr><td><kbd>Alt</kbd>+<kbd>Mayús</kbd>+<kbd>T</kbd></td><td>Reabrir pestaña cerrada</td></tr><tr><td><kbd>Ctrl</kbd>+<kbd>L</kbd></td><td>Ir a la barra de direcciones</td></tr><tr><td><kbd>Ctrl</kbd>+<kbd>D</kbd></td><td>Añadir/quitar marcador</td></tr><tr><td><kbd>Ctrl</kbd>+<kbd>F</kbd></td><td>Buscar en la página (internas y locales de confianza)</td></tr><tr><td><kbd>Ctrl</kbd>+<kbd>H</kbd></td><td>Historial</td></tr><tr><td><kbd>F5</kbd></td><td>Recargar</td></tr><tr><td><kbd>Alt</kbd>+<kbd>←</kbd> / <kbd>→</kbd></td><td>Atrás / Adelante</td></tr></table><p>Direcciones especiales: <code>mks://home</code>, <code>mks://bookmarks</code>, <code>mks://history</code>, <code>mks://settings</code>, <code>file:///Documentos/pagina.html</code> (archivos del sistema virtual).</p>`),
  source: t => shell('Código fuente', `<pre style="white-space:pre-wrap;word-break:break-all;user-select:text">${esc(t.srcOf || '')}</pre>`)
};

function open(arg) {
  let cfg = store.cfg(), tabs = [], cur = null, closed = [], nid = 1;
  const w = MKS.win({ title: 'MKS Browser', icon: 'browser', w: 940, h: 600 });
  w.bd.innerHTML = `<div class="btabs"></div><div class="tbar bnav" style="flex-wrap:nowrap"><button data-a=back title="Atrás (Alt+←)">${icon('back', 16)}</button><button data-a=fwd title="Adelante (Alt+→)">${icon('forward', 16)}</button><button data-a=reload title="Recargar (F5)">${icon('refresh', 16)}</button><button data-a=home title="Inicio">${icon('home', 16)}</button><input class="baddr" list="bsug" style="flex:1;min-width:80px" placeholder="Buscar o escribir una dirección"><datalist id="bsug"></datalist><button data-a=star title="Marcador (Ctrl+D)" style="font-size:15px">☆</button><button data-a=ext title="Abrir en el navegador real">${icon('share', 16)}</button><button data-a=zoomo title="Zoom (clic para restablecer)" style="min-width:48px">100%</button></div><div class="bprog" hidden></div><div class="bbm"></div><div class="tbar bfind" hidden><b>Buscar:</b><input class="bfq" style="width:200px"><button data-a=fn>Siguiente</button><button data-a=fp>Anterior</button><button data-a=fx style="margin-left:auto">✕</button></div><div class="bview"></div>`;
  const TS = $('.btabs', w.bd), AD = $('.baddr', w.bd), VW = $('.bview', w.bd), BM = $('.bbm', w.bd), FB = $('.bfind', w.bd), FQ = $('.bfq', w.bd), PR = $('.bprog', w.bd);
  const sbOf = u => isInt(u) ? SB_INT : isLoc(u) || u.startsWith('blob:') ? (cfg.trust ? SB_LOC + ' allow-same-origin' : SB_LOC) : SB_EXT;
  const unit = (b, t) => store.bm().some(x => x.u == cur.url);

  /* búsqueda / normalización de lo que se escribe */
  function resolveInput(s) {
    s = s.trim(); if (!s) return { u: cfg.home };
    if (/^(mks|file|blob|about):/i.test(s) || /^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return { u: s };
    if (s.startsWith('/') && FS.exists(s)) return { u: 'file://' + encodeURI(s) };
    if (!/\s/.test(s) && /^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?(\/\S*)?$/.test(s)) return { u: 'http://' + s };
    if (!/\s/.test(s) && /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(s)) return { u: 'https://' + s };
    const e = ENG[cfg.engine] || ENG.wiki; return { u: e.u.replace('%s', encodeURIComponent(s)), real: e.real && !cfg.proxy };
  }
  /* pestañas */
  function newTab(u, bg) {
    const t = { id: nid++, hist: [], idx: -1, url: '', title: 'Nueva pestaña', zoom: 100, loading: false, srcOf: '' };
    const box = H('div', 'bfr', VW); t.box = box; t.ifr = H('iframe', '', box); t.ifr.onload = () => { t.loading = false; upd() };
    t.msg = e => { const d = e.data; if (d && d.mksb && e.source === t.ifr.contentWindow) cmd(t, d.cmd, d.arg) }; addEventListener('message', t.msg);
    tabs.push(t); applyZoom(t); if (!bg) select(t);
    if (u === 'about:blank') { t.hist = [u]; t.idx = 0; t.url = u; upd() } else go(t, u || cfg.home); return t;
  }
  function select(t) { cur = t; tabs.forEach(x => x.box.style.display = x == t ? '' : 'none'); FB.hidden = true; upd() }
  function closeTab(t = cur) {
    closed.push(t.hist[t.idx]); removeEventListener('message', t.msg); t.box.remove(); const i = tabs.indexOf(t); tabs.splice(i, 1);
    if (!tabs.length) return w.close(); if (cur == t) select(tabs[Math.min(i, tabs.length - 1)]); else upd();
  }
  const applyZoom = t => { const z = t.zoom / 100; t.ifr.style.cssText = `width:${100 / z}%;height:${100 / z}%;transform:scale(${z});transform-origin:0 0` };
  const setZoom = z => { cur.zoom = Math.max(30, Math.min(300, z)); applyZoom(cur); upd() };
  /* navegación */
  async function go(t, input, push = true) {
    const r = typeof input == 'string' ? resolveInput(input) : input;
    if (r.real) { window.open(r.u, '_blank', 'noopener'); MKS.toast('Búsqueda abierta en una pestaña real del navegador'); return }
    if (push) { t.hist = t.hist.slice(0, t.idx + 1); t.hist.push(r.u); t.idx = t.hist.length - 1 }
    await render(t, r.u); upd();
  }
  async function render(t, u) {
    t.url = u; t.loading = true; t.ifr.removeAttribute('src'); t.ifr.removeAttribute('srcdoc'); t.ifr.setAttribute('sandbox', sbOf(u)); t.ifr.title = u;
    if (t.blob) { URL.revokeObjectURL(t.blob); t.blob = null }
    if (isInt(u)) {
      const pg = u.slice(6).split(/[?#]/)[0];
      const html = (PAGES[pg] || (() => shell('No encontrada', '<h1>Página no encontrada</h1><p>No existe ' + esc(u) + '</p>')))(t); t.srcOf = pg == 'source' ? t.srcOf : html; t.ifr.srcdoc = html;
      t.title = { home: 'Página de inicio', bookmarks: 'Marcadores', history: 'Historial', settings: 'Configuración', about: 'Acerca de MKS Browser', source: 'Código fuente' }[pg] || 'MKS Browser'; t.fav = 'browser'; if (pg != 'home') t.loading = true;
    } else if (isLoc(u)) {
      const p = decodeURI(u.slice(7)), n = FS.get(p); t.fav = 'file-html';
      if (!n) { t.srcOf = ''; t.title = 'Archivo no encontrado'; t.ifr.srcdoc = shell('Error', `<h1>No se encontró el archivo</h1><p>${esc(p)}</p>`); return }
      if (n.k == 'd') { t.title = FS.base(p) || 'Equipo'; t.srcOf = ''; t.ifr.srcdoc = shell(t.title, `<h1><img src="svg/folders/folder.svg"> ${esc(p)}</h1><table>${FS.list(p).map(x => `<tr><td><img src="${MKS.IC[MKS.fileIcon(FS.join(p, x))]}" width=20> <a data-u="file://${esc(encodeURI(FS.join(p, x)))}">${esc(x)}</a></td></tr>`).join('') || '<tr><td>Carpeta vacía</td></tr>'}</table>`); return }
      t.title = FS.base(p);
      if (MKS.kind(p) == 'html') { const src = await FS.text(p); t.srcOf = src; t.title = (src.match(/<title>([^<]*)/i) || [])[1]?.trim() || FS.base(p); t.blob = URL.createObjectURL(new Blob([rewrite(src, FS.dir(p))], { type: 'text/html' })); t.ifr.src = t.blob }
      else { t.srcOf = MKS.kind(p) == 'text' ? await FS.text(p) : ''; t.ifr.src = FS.url(p) }
    } else {
      if (u == 'about:blank') { t.title = 'Nueva pestaña'; t.ifr.src = 'about:blank'; return }
      let src = u; t.fav = 'globe'; t.title = host(u); t.srcOf = '';
      if (location.protocol == 'https:' && u.startsWith('http:') && !/localhost|127\./.test(u)) src = 'https:' + u.slice(5);
      if (cfg.proxy) src = cfg.proxy + encodeURIComponent(u);
      t.ifr.src = src; setTimeout(() => { if (t.loading) { t.loading = false; upd() } }, 12000);
    }
    if (!isInt(u) && u != 'about:blank') { const h = store.hist().filter(x => x.u != u); h.unshift({ t: t.title, u, d: Date.now() }); MKS.data.set('br.hist', h.slice(0, 500)) }
  }
  const back = () => { if (cur.idx > 0) { cur.idx--; go(cur, { u: cur.hist[cur.idx] }, false) } else try { cur.ifr.contentWindow.history.back() } catch (e) { } };
  const fwd = () => { if (cur.idx < cur.hist.length - 1) { cur.idx++; go(cur, { u: cur.hist[cur.idx] }, false) } else try { cur.ifr.contentWindow.history.forward() } catch (e) { } };
  const reload = () => render(cur, cur.url).then(upd);
  const home = () => go(cur, cfg.home);
  const realTab = () => { if (isInt(cur.url) || isLoc(cur.url)) return MKS.toast('Esta página es interna de MKS Desktop'); window.open(cur.url, '_blank', 'noopener') };
  /* marcadores */
  const toggleBm = () => { if (isInt(cur.url) && cur.url != 'mks://home') return MKS.toast('Las páginas internas no se marcan'); const b = store.bm(), i = b.findIndex(x => x.u == cur.url); if (i >= 0) b.splice(i, 1); else b.unshift({ t: cur.title, u: cur.url }); MKS.data.set('br.bm', b); upd(); refreshInt() };
  const refreshInt = () => tabs.forEach(t => { if (['mks://bookmarks', 'mks://home', 'mks://history', 'mks://settings'].includes(t.url)) render(t, t.url) });
  async function cmd(t, c, a) {
    const b = store.bm();
    if (c == 'go') return go(t, a);
    if (c == 'bm-del') { b.splice(+a, 1); MKS.data.set('br.bm', b) } else if (c == 'bm-clear') { MKS.data.set('br.bm', []) }
    else if (c == 'bm-ren') { const n = await MKS.prompt('Nombre del marcador:', b[+a].t); if (n) { b[+a].t = n; MKS.data.set('br.bm', b) } }
    else if (c == 'bm-export') MKS.download('marcadores-mks.json', JSON.stringify(b, null, 2), 'application/json');
    else if (c == 'bm-import') importBm(); else if (c == 'hist-clear') MKS.data.set('br.hist', []);
    else if (c == 'hist-del') { const h = store.hist(); h.splice(+a, 1); MKS.data.set('br.hist', h) }
    else if (c == 'cfg') { cfg = { ...cfg, ...a }; MKS.data.set('br.cfg', cfg); MKS.toast('Configuración guardada') }
    refreshInt(); upd();
  }
  async function importBm() { const [f] = await MKS.pickReal('.json'); if (!f) return; try { const n = JSON.parse(await f.text()).filter(x => x.u && x.t), b = store.bm(); n.forEach(x => { if (!b.some(y => y.u == x.u)) b.push({ t: String(x.t), u: String(x.u) }) }); MKS.data.set('br.bm', b); refreshInt(); upd(); MKS.toast(n.length + ' marcador(es) importado(s)') } catch (e) { MKS.alert('El archivo no es una lista de marcadores válida.') } }
  /* archivos */
  async function openFile() { const p = await MKS.pick({ mode: 'open', title: 'Abrir archivo en MKS Browser', dir: '/Documentos' }); p && newTab('file://' + encodeURI(p)) }
  async function openReal() { const [f] = await MKS.pickReal(''); if (!f) return; const t = newTab('about:blank'); const k = MKS.kind(f.name); if (k == 'html') { const s = await f.text(); t.srcOf = s; t.title = (s.match(/<title>([^<]*)/i) || [])[1] || f.name; t.url = 'blob:' + f.name; t.blob = URL.createObjectURL(new Blob([s], { type: 'text/html' })); t.ifr.setAttribute('sandbox', sbOf('blob:')); t.ifr.src = t.blob } else { t.title = f.name; t.url = 'blob:' + f.name; t.blob = URL.createObjectURL(f); t.ifr.setAttribute('sandbox', sbOf('blob:')); t.ifr.src = t.blob } t.fav = 'file-html'; upd() }
  async function savePage() { if (!cur.srcOf) return MKS.toast('Solo se pueden guardar páginas internas o locales'); const p = await MKS.pick({ mode: 'save', name: (cur.title || 'pagina').replace(/[\\/:*?"<>|]/g, '_') + '.html', dir: '/Documentos' }); p && (FS.write(p, cur.srcOf, 'text/html'), MKS.toast('Página guardada')) }
  const viewSource = () => { if (!cur.srcOf) return MKS.toast('El código fuente solo está disponible en páginas internas y locales (los sitios externos lo bloquean)'); const t = newTab('about:blank'); t.srcOf = cur.srcOf; go(t, 'mks://source') };
  const sameOrigin = () => { try { return cur.ifr.contentWindow.document && true } catch (e) { return false } };
  const print = () => { try { cur.ifr.contentWindow.focus(); cur.ifr.contentWindow.print() } catch (e) { MKS.toast('No se puede imprimir una página externa desde aquí. Ábrela en el navegador real.') } };
  const find = (back = false) => { if (!sameOrigin()) return MKS.toast('Buscar en la página solo funciona en páginas internas y locales de confianza'); if (!FQ.value) return; if (!cur.ifr.contentWindow.find(FQ.value, false, back, true)) MKS.toast('No se encontró «' + FQ.value + '»') };
  const showFind = () => { FB.hidden = false; FQ.focus(); FQ.select() };
  const fullscreen = () => document.fullscreenElement ? document.exitFullscreen() : w.el.requestFullscreen?.();
  /* interfaz */
  function upd() {
    if (!cur) return;
    TS.innerHTML = tabs.map(t => `<div class="bt${t == cur ? ' on' : ''}" data-id="${t.id}" title="${esc(t.title)}">${icon(t.fav || 'browser', 14)}<span>${esc(t.title)}</span><b data-x>✕</b></div>`).join('') + '<div class="bplus" title="Nueva pestaña (Alt+T)">+</div>';
    if (document.activeElement != AD) AD.value = cur.url == 'mks://home' ? '' : cur.url;
    $('[data-a=back]', w.bd).disabled = cur.idx <= 0 && !cur.url.startsWith('http'); $('[data-a=fwd]', w.bd).disabled = cur.idx >= cur.hist.length - 1;
    $('[data-a=star]', w.bd).textContent = unit() ? '★' : '☆'; $('[data-a=zoomo]', w.bd).textContent = cur.zoom + '%';
    PR.hidden = !cur.loading; w.title(cur.title + ' - MKS Browser');
    BM.hidden = !cfg.bar; BM.innerHTML = store.bm().slice(0, 14).map((x, i) => `<span data-i="${i}" title="${esc(x.u)}">${icon('favorite', 14)}${esc(x.t)}</span>`).join('') || '<i style="padding:2px 8px;color:#778">Los marcadores aparecen aquí (☆ en la barra de direcciones)</i>';
    $('#bsug', w.bd).innerHTML = [...store.bm().map(x => x.u), ...store.hist().slice(0, 30).map(x => x.u)].map(u => `<option value="${esc(u)}">`).join('');
    w.status(isInt(cur.url) ? 'Página interna' : isLoc(cur.url) ? 'Archivo local' : (cur.loading ? 'Cargando… ' : '') + 'Si la página sale en blanco, el sitio no permite mostrarse en un marco: usa ↗ para abrirla en el navegador real');
  }
  TS.onclick = e => { if (e.target.closest('.bplus')) return newTab(); const t = e.target.closest('.bt'); if (!t) return; const tab = tabs.find(x => x.id == t.dataset.id); e.target.dataset.x != null ? closeTab(tab) : select(tab) };
  TS.onauxclick = e => { const t = e.target.closest('.bt'); if (t && e.button == 1) closeTab(tabs.find(x => x.id == t.dataset.id)) };
  TS.oncontextmenu = e => { const t = e.target.closest('.bt'); if (!t) return; const tab = tabs.find(x => x.id == t.dataset.id); MKS.ctx(e, [['Recargar', () => { select(tab); reload() }], ['Duplicar pestaña', () => newTab(tab.url)], ['Cerrar pestaña', () => closeTab(tab)], ['Cerrar las demás', () => tabs.filter(x => x != tab).forEach(closeTab)]]) };
  BM.onclick = e => { const s = e.target.closest('[data-i]'); s && go(cur, store.bm()[+s.dataset.i].u) };
  BM.oncontextmenu = e => { const s = e.target.closest('[data-i]'); if (!s) return; const i = +s.dataset.i; MKS.ctx(e, [['Abrir', () => go(cur, store.bm()[i].u)], ['Abrir en pestaña nueva', () => newTab(store.bm()[i].u)], ['Quitar marcador', () => { const b = store.bm(); b.splice(i, 1); MKS.data.set('br.bm', b); upd(); refreshInt() }]]) };
  w.bd.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; ({ back, fwd, reload, home, star: toggleBm, ext: realTab, zoomo: () => setZoom(100), fn: () => find(), fp: () => find(true), fx: () => FB.hidden = true })[a]?.() };
  AD.onkeydown = e => { if (e.key == 'Enter') { go(cur, AD.value); AD.blur(); w.el.focus() } if (e.key == 'Escape') { AD.value = cur.url; AD.blur(); w.el.focus() } };
  AD.onfocus = () => AD.select(); AD.onblur = upd;
  FQ.onkeydown = e => { if (e.key == 'Enter') find(e.shiftKey); if (e.key == 'Escape') FB.hidden = true };
  w.keys({ 'alt+t': () => newTab(), 'alt+w': () => closeTab(), 'alt+shift+t': () => closed.length && newTab(closed.pop()), 'ctrl+l': () => AD.focus(), 'ctrl+d': toggleBm, 'f5': reload, 'ctrl+r': reload, 'alt+arrowleft': back, 'alt+arrowright': fwd, 'alt+home': home, 'ctrl+f': showFind, 'ctrl+h': () => newTab('mks://history'), 'ctrl+p': print, 'f11': fullscreen });
  const next = d => select(tabs[(tabs.indexOf(cur) + d + tabs.length) % tabs.length]);
  w.menu([
    ['Archivo', [['Nueva pestaña', 'Alt+T', () => newTab()], ['Nueva ventana', '', () => MKS.launch('browser')], ['Abrir archivo…', '', openFile], ['Abrir archivo de mi equipo…', '', openReal], '-', ['Guardar página como…', '', savePage], ['Imprimir…', 'Ctrl+P', print], '-', ['Cerrar pestaña', 'Alt+W', () => closeTab()], ['Cerrar ventana', '', () => w.close()]]],
    ['Edición', [['Copiar dirección', '', () => navigator.clipboard?.writeText(cur.url).then(() => MKS.toast('Dirección copiada'), () => MKS.toast('El navegador bloqueó el portapapeles'))], ['Pegar y buscar', '', async () => { try { go(cur, await navigator.clipboard.readText()) } catch (e) { MKS.toast('El navegador bloqueó el portapapeles') } }], '-', ['Buscar en la página…', 'Ctrl+F', showFind], ['Ir a la barra de direcciones', 'Ctrl+L', () => AD.focus()]]],
    ['Ver', [['Recargar', 'F5', reload], ['Página de inicio', 'Alt+Inicio', home], '-', ['Acercar', '', () => setZoom(cur.zoom + 10)], ['Alejar', '', () => setZoom(cur.zoom - 10)], ['Tamaño real', '', () => setZoom(100)], '-', ['Pantalla completa', 'F11', fullscreen], ['Barra de marcadores', '', () => { cfg.bar = !cfg.bar; MKS.data.set('br.cfg', cfg); upd() }, () => ({ check: cfg.bar })], ['Código fuente de la página', '', viewSource]]],
    ['Historial', () => [['Atrás', 'Alt+←', back], ['Adelante', 'Alt+→', fwd], '-', ...store.hist().slice(0, 10).map(x => [(x.t || x.u).slice(0, 48), '', () => go(cur, x.u)]), ...(store.hist().length ? ['-'] : []), ['Mostrar todo el historial', 'Ctrl+H', () => newTab('mks://history')], ['Borrar historial', '', async () => { if (await MKS.confirm('¿Borrar todo el historial?')) { MKS.data.set('br.hist', []); refreshInt(); upd() } }]]],
    ['Marcadores', () => [[unit() ? 'Quitar marcador de esta página' : 'Añadir esta página a marcadores', 'Ctrl+D', toggleBm], ['Administrar marcadores', '', () => newTab('mks://bookmarks')], ['Exportar marcadores…', '', () => cmd(cur, 'bm-export')], ['Importar marcadores…', '', importBm], '-', ...store.bm().slice(0, 12).map(x => [x.t.slice(0, 48), '', () => go(cur, x.u)])]],
    ['Herramientas', [['Duplicar pestaña', '', () => newTab(cur.url)], ['Reabrir pestaña cerrada', 'Alt+Mayús+T', () => closed.length && newTab(closed.pop()), () => ({ off: !closed.length })], ['Pestaña siguiente', '', () => next(1)], ['Pestaña anterior', '', () => next(-1)], ['Recargar todas las pestañas', '', () => tabs.forEach(t => render(t, t.url).then(upd))], '-', ['Abrir en el navegador real', '', realTab], ['Páginas locales de confianza', '', () => { cfg.trust = !cfg.trust; MKS.data.set('br.cfg', cfg); reload() }, () => ({ check: cfg.trust })], '-', ['Configuración del navegador', '', () => newTab('mks://settings')]]],
    ['Ayuda', [['Acerca de MKS Browser', '', () => newTab('mks://about')], ['Manual de MKS Desktop', '', () => MKS.launch('help')]]]
  ]);
  w.onarg = a => a.path && newTab('file://' + encodeURI(a.path));
  const oc = w.close; w.close = async f => { const r = await oc(f); if (r) tabs.forEach(t => { removeEventListener('message', t.msg); t.blob && URL.revokeObjectURL(t.blob) }); return r };
  newTab(arg?.path ? 'file://' + encodeURI(arg.path) : typeof arg == 'string' ? arg : cfg.home); return w;
}
MKS.app({ id: 'browser', name: 'MKS Browser', icon: 'browser', pin: 2, desktop: 3, cat: 'Internet', file: true, ext: ['html', 'htm', 'pdf', 'svg'], open });
})();
