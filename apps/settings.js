/* Panel de control: personalización, sistema, sonido, almacenamiento y restablecer */
(function () {
const { $, $$, H, esc, icon, fs: FS } = MKS;
function open(arg) {
  let tab = arg?.tab || 'look';
  const w = MKS.win({ title: 'Panel de control', icon: 'control-panel', w: 600, h: 460 });
  w.bd.innerHTML = '<div class="ex"><div class="side" style="width:160px"></div><div class="stb" style="flex:1;overflow:auto;padding:12px 16px"></div></div>';
  const S = $('.side', w.bd), B = $('.stb', w.bd), TABS = [['look', 'Personalización', 'paint'], ['sys', 'Sistema', 'computer'], ['snd', 'Sonido', 'speaker'], ['disk', 'Almacenamiento', 'drive-hdd'], ['about', 'Acerca de', 'info']];
  S.innerHTML = TABS.map(t => `<div data-t="${t[0]}">${icon(t[2], 18)}<span>${t[1]}</span></div>`).join('');
  const s = MKS.set;
  async function draw() {
    $$('div', S).forEach(d => d.classList.toggle('cur', d.dataset.t == tab));
    if (tab == 'look') B.innerHTML = `<h3>Fondo de escritorio</h3><div class="wps">${MKS.WP.map((x, i) => `<div data-wp="${i}" class="${!s.wallPath && s.wall == i ? 'cur' : ''}" style="background:${x[1]}"><span>${x[0]}</span></div>`).join('')}</div><p><button class="btn" data-a=wpup>Subir imagen desde mi equipo…</button> <button class="btn" data-a=wppick>Elegir de mis archivos…</button></p>${s.wallPath ? `<p><small>Imagen actual: ${esc(s.wallPath)}</small></p>` : ''}<h3>Color de las ventanas</h3><div class="wps">${MKS.COLORS.map(c => `<div data-hue="${c[1]}" class="${s.hue == c[1] ? 'cur' : ''}" style="background:rgb(${c[1]});height:40px"><span>${c[0]}</span></div>`).join('')}</div><h3>Transparencia</h3><input type="range" min="25" max="100" value="${Math.round(s.glass * 100)}" data-glass style="width:260px"> <b>${Math.round(s.glass * 100)}%</b>`;
    else if (tab == 'sys') B.innerHTML = `<h3>Usuario</h3><p>Nombre: <input data-user value="${esc(s.user)}"> <button class="btn" data-a=user>Guardar</button></p><h3>Hora</h3><p><label><input type="checkbox" data-h24${s.h24 ? ' checked' : ''}> Reloj de 24 horas</label></p><h3>Restablecer</h3><p><button class="btn" data-a=reset>Restablecer MKS Desktop…</button><br><small>Borra archivos, ajustes y datos de las apps de este navegador.</small></p>`;
    else if (tab == 'snd') B.innerHTML = `<h3>Volumen general</h3><input type="range" min="0" max="100" value="${Math.round(s.vol * 100)}" data-vol style="width:260px"> <b>${Math.round(s.vol * 100)}%</b><p><small>Afecta al Reproductor, las alarmas y el temporizador. También puedes cambiarlo desde el icono de volumen de la barra.</small></p><p><button class="btn" data-a=beep>Probar sonido</button></p>`;
    else if (tab == 'disk') { const est = await navigator.storage?.estimate?.().catch(() => null), tot = FS.size(FS.root); B.innerHTML = `<h3>Sistema de archivos virtual</h3><p>Usado: <b>${MKS.fmtSize(tot)}</b> ${FS.volatile ? '(sin guardado permanente)' : '(guardado en este navegador)'}</p>${est ? `<p>Almacenamiento del navegador para este sitio: ${MKS.fmtSize(est.usage)} de ${MKS.fmtSize(est.quota)}</p>` : ''}<p><button class="btn" data-a=persist>Pedir almacenamiento persistente</button> <button class="btn" data-a=trash>Vaciar papelera</button></p><p><small>Los archivos viven en IndexedDB del navegador: no se suben a ningún servidor.</small></p>` }
    else B.innerHTML = `<h3>MKS Desktop 1.0</h3><p>Entorno de escritorio web estilo Aero Glass.<br>Apps incluidas: ${Object.values(MKS.apps).map(a => esc(a.name)).join(', ')}.</p><p>Iconos: Aero Glass Icons (CC0). Consulta el manual para crear tus propias apps.</p><p><button class="btn" data-a=help>Abrir manual</button></p>`;
    w.status(TABS.find(t => t[0] == tab)[1]);
  }
  const wall = p => { MKS.setSet('wallPath', p); draw() };
  w.bd.onclick = async e => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; return draw() }
    const wp = e.target.closest('[data-wp]'); if (wp) { MKS.setSet('wallPath', ''); MKS.setSet('wall', +wp.dataset.wp); return draw() }
    const hu = e.target.closest('[data-hue]'); if (hu) { MKS.setSet('hue', hu.dataset.hue); return draw() }
    const a = e.target.dataset.a; if (!a) return;
    if (a == 'wpup') { const [f] = await MKS.pickReal('image/*'); if (f) { const p = FS.create('/Imágenes', f.name, f, f.type || FS.mime(f.name)); wall(p) } }
    else if (a == 'wppick') { const p = await MKS.pick({ mode: 'open', title: 'Elegir fondo', dir: '/Imágenes', exts: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'] }); p && wall(p) }
    else if (a == 'user') { MKS.setSet('user', $('[data-user]', w.bd).value.trim() || 'Usuario'); MKS.toast('Nombre actualizado') }
    else if (a == 'beep') { try { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 660; g.gain.value = .2 * s.vol; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + .3) } catch (x) { } }
    else if (a == 'persist') { const ok = await navigator.storage?.persist?.(); MKS.toast(ok ? 'Almacenamiento persistente concedido' : 'El navegador no lo concedió') }
    else if (a == 'trash') { if (await MKS.confirm('¿Vaciar la papelera?')) FS.empty(); draw() }
    else if (a == 'help') MKS.launch('help')
    else if (a == 'reset' && await MKS.confirm('Se borrarán TODOS los archivos, ajustes y datos de MKS Desktop en este navegador.\n¿Continuar?')) { Object.keys(localStorage).filter(k => k.startsWith('mks.') || k == 'fs1').forEach(k => localStorage.removeItem(k)); FS.volatile = true; indexedDB.deleteDatabase('mks-os').onsuccess = () => location.reload(); setTimeout(() => location.reload(), 1500) }
  };
  w.bd.oninput = e => { const d = e.target.dataset; if ('glass' in d) { MKS.setSet('glass', e.target.value / 100); e.target.nextElementSibling.textContent = e.target.value + '%' } if ('vol' in d) { MKS.setSet('vol', e.target.value / 100); e.target.nextElementSibling.textContent = e.target.value + '%' } };
  w.bd.onchange = e => { if ('h24' in e.target.dataset) MKS.setSet('h24', e.target.checked) };
  w.onarg = a => { if (a.tab) { tab = a.tab; draw() } };
  w.menu([['Archivo', [['Cerrar', '', () => w.close()]]]]); draw(); return w;
}
MKS.app({ id: 'settings', name: 'Panel de control', icon: 'control-panel', single: true, desktop: 11, cat: 'Sistema', open });
})();
