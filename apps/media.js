/* Reproductor multimedia: audio y video, lista de reproducción, streams por URL, listas .m3u, aleatorio y repetir */
(function () {
const { $, $$, H, esc, icon, fs: FS } = MKS;
const fmtT = s => isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '--:--';
function open(arg) {
  let list = [], idx = -1, shuffle = false, rep = 0, vol = MKS.data.get('media.vol', 1), seeking = false;   // rep: 0 no, 1 lista, 2 pista
  const w = MKS.win({ title: 'Reproductor multimedia', icon: 'music', w: 640, h: 440 });
  w.bd.innerHTML = `<div class="mp"><div class="mst"><video class="mv" playsinline></video><div class="mcover">${icon('vinyl', 96)}<div class="mnow">Nada en reproducción</div></div></div><div class="mpl"></div></div><div class="mctl"><input type="range" class="mseek" min="0" max="1000" value="0"><div class="mrow"><button data-a="prev" title="Anterior">${icon('previous', 18)}</button><button data-a="play" title="Reproducir / Pausa (Espacio)">${icon('play', 22)}</button><button data-a="stop" title="Detener">${icon('stop', 18)}</button><button data-a="next" title="Siguiente">${icon('next', 18)}</button><span class="mt">0:00 / 0:00</span><button data-a="shuf" title="Aleatorio">🔀</button><button data-a="rep" title="Repetir">🔁</button><select class="msp" title="Velocidad"><option>0.5</option><option>0.75</option><option selected>1</option><option>1.25</option><option>1.5</option><option>2</option></select><button data-a="mute" title="Silenciar">${icon('volume', 18)}</button><input type="range" class="mvol" min="0" max="100" value="${vol * 100}" style="width:90px"></div></div>`;
  const V = $('.mv', w.bd), PL = $('.mpl', w.bd), SK = $('.mseek', w.bd), TT = $('.mt', w.bd), NOW = $('.mnow', w.bd), CV = $('.mcover', w.bd), PB = $('[data-a=play]', w.bd);
  const applyVol = () => { V.volume = Math.min(1, vol * MKS.set.vol) }; applyVol(); const ov = MKS.on('settings', k => k == 'vol' && applyVol());
  const kind = it => MKS.kind(it.name) == 'video' ? 'video' : 'audio';
  const src = it => it.path ? FS.url(it.path) : it.url;
  const draw = () => { PL.innerHTML = list.map((it, i) => `<div class="pi${i == idx ? ' sel' : ''}" data-i="${i}" title="${esc(it.path || it.url)}">${icon(kind(it) == 'video' ? 'film' : 'music', 16)}<span>${esc(it.name)}</span><b data-x="${i}" title="Quitar">✕</b></div>`).join('') || '<i class="empty" style="padding:14px">Lista vacía.<br>Usa Archivo ▸ Añadir…</i>'; w.status(list.length + ' pista(s)', shuffle ? 'Aleatorio' : '', ['Sin repetir', 'Repetir lista', 'Repetir pista'][rep], vol == 0 ? 'Silencio' : 'Volumen ' + Math.round(vol * 100) + '%') };
  const show = () => { PB.innerHTML = icon(V.paused ? 'play' : 'pause', 22) };
  function play(i) {
    if (i < 0 || i >= list.length) return; idx = i; const it = list[i], isV = kind(it) == 'video';
    V.src = src(it); V.playbackRate = +$('.msp', w.bd).value; V.play().catch(() => MKS.toast('No se pudo reproducir «' + it.name + '». Revisa el formato o la URL.'));
    V.style.display = isV ? 'block' : 'none'; CV.style.display = isV ? 'none' : 'flex'; NOW.textContent = it.name; w.title(it.name + ' - Reproductor'); draw();
  }
  const nextIdx = d => { if (!list.length) return -1; if (shuffle && d > 0) return Math.floor(Math.random() * list.length); const n = idx + d; return n >= list.length ? (rep == 1 ? 0 : -1) : n < 0 ? list.length - 1 : n };
  const toggle = () => { if (idx < 0) return list.length && play(0); V.paused ? V.play() : V.pause() };
  const stop = () => { V.pause(); V.currentTime = 0; show() };
  const add = (its, go) => { const first = list.length; list.push(...its); draw(); if (go && its.length) play(first) };
  const itemOf = p => ({ name: FS.base(p), path: p });
  V.onended = () => { if (rep == 2) return play(idx); const n = nextIdx(1); n < 0 ? (show(), stop()) : play(n) };
  V.onplay = V.onpause = show; V.onerror = () => V.src && MKS.toast('Error de reproducción en «' + (list[idx]?.name || '') + '»');
  V.ontimeupdate = () => { if (!seeking && V.duration) SK.value = V.currentTime / V.duration * 1000; TT.textContent = fmtT(V.currentTime) + ' / ' + fmtT(V.duration) };
  SK.oninput = () => { seeking = true; if (V.duration) V.currentTime = SK.value / 1000 * V.duration }; SK.onchange = () => seeking = false;
  $('.mvol', w.bd).oninput = e => { vol = e.target.value / 100; MKS.data.set('media.vol', vol); applyVol(); draw() };
  $('.msp', w.bd).onchange = e => V.playbackRate = +e.target.value;
  const act = { prev: () => play(V.currentTime > 3 ? idx : nextIdx(-1)), next: () => { const n = nextIdx(1); n >= 0 && play(n) }, play: toggle, stop, shuf: () => { shuffle = !shuffle; $('[data-a=shuf]', w.bd).classList.toggle('on', shuffle); draw() }, rep: () => { rep = (rep + 1) % 3; $('[data-a=rep]', w.bd).classList.toggle('on', rep > 0); $('[data-a=rep]', w.bd).textContent = rep == 2 ? '🔂' : '🔁'; draw() }, mute: () => { V.muted = !V.muted; $('[data-a=mute]', w.bd).innerHTML = icon(V.muted ? 'mute' : 'volume', 18) } };
  w.bd.onclick = e => { const a = e.target.closest('[data-a]'); if (a) return act[a.dataset.a](); const x = e.target.closest('[data-x]'); if (x) { const i = +x.dataset.x; list.splice(i, 1); if (i < idx) idx--; else if (i == idx) { stop(); V.removeAttribute('src'); idx = -1; NOW.textContent = 'Nada en reproducción' } draw(); return } const r = e.target.closest('.pi[data-i]'); r && play(+r.dataset.i) };
  V.onclick = toggle; V.ondblclick = () => V.requestFullscreen?.();
  async function addFiles() { const p = await MKS.pick({ mode: 'open', title: 'Añadir a la lista', dir: '/Música', exts: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'mp4', 'webm', 'ogv', 'mov'] }); p && add([itemOf(p)], idx < 0) }
  async function addFolder() { const d = await MKS.prompt('Ruta de la carpeta del sistema (ej. /Música):', '/Música', 'Añadir carpeta'); if (!d) return; if (!FS.isDir(d)) return MKS.alert('La carpeta no existe.'); const its = FS.list(d).map(n => FS.join(d, n)).filter(p => ['audio', 'video'].includes(MKS.kind(p)) && FS.get(p).k == 'f').map(itemOf); its.length ? add(its, idx < 0) : MKS.toast('No hay archivos multimedia en esa carpeta') }
  async function addReal() { const fs = await MKS.pickReal('audio/*,video/*', true); fs.length && add(fs.map(f => ({ name: f.name, url: URL.createObjectURL(f) })), idx < 0) }
  async function addUrl() { const u = await MKS.prompt('Dirección del archivo o stream (http/https):', 'https://', 'Añadir URL'); if (u && /^https?:\/\//i.test(u)) add([{ name: u.replace(/^https?:\/\//, '').slice(0, 60), url: u }], true) }
  async function saveList() { const p = await MKS.pick({ mode: 'save', title: 'Guardar lista', name: 'Lista.m3u', dir: '/Música', exts: ['m3u'] }); if (p) { FS.write(p, '#EXTM3U\n' + list.filter(i => i.path || /^https?:/.test(i.url)).map(i => `#EXTINF:-1,${i.name}\n${i.path || i.url}`).join('\n'), 'text/plain'); MKS.toast('Lista guardada') } }
  async function loadList(path) { const p = path || await MKS.pick({ mode: 'open', title: 'Abrir lista', dir: '/Música', exts: ['m3u'] }); if (!p) return; const its = (await FS.text(p)).split(/\r?\n/).filter(l => l && !l.startsWith('#')).map(l => /^https?:/.test(l) ? { name: l.replace(/^https?:\/\//, '').slice(0, 60), url: l } : FS.exists(l) ? itemOf(l) : null).filter(Boolean); add(its, true) }
  w.menu([['Archivo', [['Añadir archivo…', 'Ctrl+O', addFiles], ['Añadir carpeta…', '', addFolder], ['Añadir desde mi equipo…', '', addReal], ['Añadir URL / stream…', '', addUrl], '-', ['Abrir lista (.m3u)…', '', () => loadList()], ['Guardar lista…', '', saveList], '-', ['Vaciar lista', '', () => { stop(); V.removeAttribute('src'); list = []; idx = -1; NOW.textContent = 'Nada en reproducción'; draw() }], ['Salir', '', () => w.close()]]],
  ['Reproducción', [['Reproducir / Pausa', 'Espacio', toggle], ['Detener', '', stop], ['Anterior', '', act.prev], ['Siguiente', '', act.next], '-', ['Aleatorio', '', act.shuf, () => ({ check: shuffle })], ['Repetir lista', '', () => { rep = rep == 1 ? 0 : 1; draw() }, () => ({ check: rep == 1 })], ['Repetir pista', '', () => { rep = rep == 2 ? 0 : 2; draw() }, () => ({ check: rep == 2 })], '-', ['Retroceder 10 s', '←', () => V.currentTime -= 10], ['Adelantar 10 s', '→', () => V.currentTime += 10]]],
  ['Ver', [['Pantalla completa (video)', 'Doble clic', () => V.requestFullscreen?.()]]],
  ['Ayuda', [['Formatos', '', () => MKS.alert('El reproductor usa los códecs de tu navegador: MP3, WAV, OGG, M4A/AAC, FLAC, MP4 (H.264) y WebM normalmente funcionan.\nPara radio en línea usa Archivo ▸ Añadir URL / stream.')]]]]);
  w.keys({ ' ': toggle, 'arrowleft': () => V.currentTime -= 10, 'arrowright': () => V.currentTime += 10, 'ctrl+o': addFiles });
  w.onarg = a => { if (a.path) /\.m3u$/i.test(a.path) ? loadList(a.path) : add([itemOf(a.path)], true) };
  const oc = w.close; w.close = async f => { const r = await oc(f); if (r) { V.pause(); V.removeAttribute('src'); MKS.off('settings', ov) } return r };
  draw(); show(); if (arg?.path) w.onarg(arg); return w;
}
MKS.app({ id: 'media', name: 'Reproductor multimedia', icon: 'music', pin: 6, desktop: 7, single: true, cat: 'Multimedia', file: true, ext: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'mp4', 'webm', 'ogv', 'mov', 'm3u'], open });
})();
