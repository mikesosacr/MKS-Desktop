/* Visor de imágenes: zoom, giro, volteo, pase de diapositivas, navegar por la carpeta, fondo de escritorio */
(function () {
const { $, $$, H, esc, icon, fs: FS } = MKS;
const imgs = d => FS.list(d).map(n => FS.join(d, n)).filter(p => FS.get(p).k == 'f' && MKS.kind(p) == 'image');
function open(arg) {
  let path = arg?.path || '', z = 1, x = 0, y = 0, r = 0, fx = 1, fy = 1, fit = true, timer = null, drag = null;
  const w = MKS.win({ title: 'Visor de imágenes', icon: 'photos', w: 720, h: 500 });
  w.bd.innerHTML = `<div class="tbar vbar"><button data-a=prev title="Anterior (←)">${icon('back', 16)}</button><button data-a=next title="Siguiente (→)">${icon('forward', 16)}</button><button data-a=zin title="Acercar (+)">+</button><button data-a=zout title="Alejar (-)">−</button><button data-a=fit title="Ajustar a la ventana">Ajustar</button><button data-a=one title="Tamaño real">100%</button><button data-a=rl title="Girar a la izquierda">⟲</button><button data-a=rr title="Girar a la derecha">⟳</button><button data-a=show title="Presentación">▶ Presentación</button></div><div class="vst"><img class="vim" draggable="false"><i class="empty vem">Abre una imagen desde Archivo ▸ Abrir</i></div>`;
  const ST = $('.vst', w.bd), IM = $('.vim', w.bd), EM = $('.vem', w.bd);
  const apply = () => { if (fit && IM.naturalWidth) { const q = (r / 90) % 2 ? [IM.naturalHeight, IM.naturalWidth] : [IM.naturalWidth, IM.naturalHeight]; z = Math.min(ST.clientWidth / q[0], ST.clientHeight / q[1], 1); x = y = 0 } IM.style.transform = `translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) rotate(${r}deg) scale(${z * fx},${z * fy})`; w.status(path ? FS.base(path) : '', IM.naturalWidth ? `${IM.naturalWidth} × ${IM.naturalHeight} px` : '', Math.round(z * 100) + '%', path && FS.get(path) ? MKS.fmtSize(FS.size(FS.get(path))) : '') };
  function show(p) { if (!p || !FS.exists(p)) { path = ''; IM.style.display = 'none'; EM.style.display = ''; return apply() } path = p; z = 1; x = y = 0; r = 0; fx = fy = 1; fit = true; IM.style.display = ''; EM.style.display = 'none'; IM.src = FS.url(p); w.title(FS.base(p) + ' - Visor de imágenes'); IM.onload = apply }
  const step = d => { if (!path) return; const l = imgs(FS.dir(path)), i = l.indexOf(path); if (l.length > 1) show(l[(i + d + l.length) % l.length]) };
  const zoom = f => { fit = false; z = Math.max(.05, Math.min(16, z * f)); apply() };
  const stopShow = () => { clearInterval(timer); timer = null; $('[data-a=show]', w.bd).textContent = '▶ Presentación' };
  const slide = () => { if (timer) return stopShow(); if (!path) return; $('[data-a=show]', w.bd).textContent = '■ Detener'; timer = setInterval(() => step(1), 3000) };
  const act = { prev: () => step(-1), next: () => step(1), zin: () => zoom(1.25), zout: () => zoom(.8), fit: () => { fit = true; r = r; apply() }, one: () => { fit = false; z = 1; x = y = 0; apply() }, rl: () => { r -= 90; apply() }, rr: () => { r += 90; apply() }, show: slide };
  w.bd.onclick = e => { const a = e.target.closest('[data-a]'); a && act[a.dataset.a]() };
  ST.onwheel = e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15) };
  ST.onpointerdown = e => { if (!path) return; fit = false; drag = [e.clientX - x, e.clientY - y]; ST.setPointerCapture(e.pointerId); ST.style.cursor = 'grabbing' };
  ST.onpointermove = e => { if (drag) { x = e.clientX - drag[0]; y = e.clientY - drag[1]; apply() } }; ST.onpointerup = () => { drag = null; ST.style.cursor = '' };
  ST.ondblclick = act.fit; new ResizeObserver(() => fit && apply()).observe(ST);
  async function openDoc() { const p = await MKS.pick({ mode: 'open', title: 'Abrir imagen', dir: path ? FS.dir(path) : '/Imágenes', exts: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'] }); p && show(p) }
  async function del() { if (path && await MKS.confirm(`¿Mover «${FS.base(path)}» a la papelera?`)) { const l = imgs(FS.dir(path)), i = l.indexOf(path); FS.trash(path); const n = imgs(FS.dir(l[i] ? FS.dir(l[i]) : '/Imágenes')); show(n[Math.min(i, n.length - 1)] || '') } }
  w.menu([['Archivo', [['Abrir…', 'Ctrl+O', openDoc], ['Abrir en Paint', '', () => path && MKS.launch('paint', { path })], ['Establecer como fondo de escritorio', '', () => path && (MKS.setSet('wallPath', path), MKS.toast('Fondo de escritorio actualizado'))], ['Descargar a mi equipo', '', () => path && MKS.download(FS.base(path), FS.read(path), FS.get(path).t)], ['Eliminar', 'Supr', del], ['Propiedades', '', () => path && MKS.props(path)], '-', ['Salir', '', () => w.close()]]],
  ['Ver', [['Siguiente', '→', act.next], ['Anterior', '←', act.prev], '-', ['Acercar', '+', act.zin], ['Alejar', '-', act.zout], ['Ajustar a la ventana', '', act.fit], ['Tamaño real', '', act.one], '-', ['Girar a la derecha', '', act.rr], ['Girar a la izquierda', '', act.rl], ['Voltear horizontalmente', '', () => { fx *= -1; apply() }], ['Voltear verticalmente', '', () => { fy *= -1; apply() }], '-', ['Presentación', 'F5', slide, () => ({ check: !!timer })], ['Pantalla completa', 'F11', () => w.el.requestFullscreen?.()]]]]);
  w.keys({ 'arrowleft': act.prev, 'arrowright': act.next, '+': act.zin, '=': act.zin, '-': act.zout, 'delete': del, 'f5': slide, 'ctrl+o': openDoc, 'f11': () => w.el.requestFullscreen?.() });
  w.onarg = a => a.path && show(a.path); const oc = w.close; w.close = async f => { stopShow(); return oc(f) };
  show(path); return w;
}
MKS.app({ id: 'imageviewer', name: 'Visor de imágenes', icon: 'photos', pin: 7, desktop: 8, cat: 'Multimedia', file: true, ext: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'], open });
})();
