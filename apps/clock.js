/* Reloj y calendario: calendario con eventos, alarmas, cronómetro, temporizador y reloj mundial.
   Las alarmas y el temporizador siguen activos aunque cierres la ventana (viven fuera de ella). */
(function () {
const { $, $$, H, esc } = MKS;
const pad = n => String(n).padStart(2, '0'), key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const ZONES = [['Costa Rica', 'America/Costa_Rica'], ['UTC', 'UTC'], ['Nueva York', 'America/New_York'], ['Ciudad de México', 'America/Mexico_City'], ['Madrid', 'Europe/Madrid'], ['Londres', 'Europe/London'], ['Tokio', 'Asia/Tokyo'], ['Sídney', 'Australia/Sydney']];
let ac; const beep = (n = 4) => { try { ac = ac || new AudioContext(); ac.resume(); for (let i = 0; i < n; i++) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.value = .15 * MKS.set.vol; o.connect(g).connect(ac.destination); o.start(ac.currentTime + i * .4); o.stop(ac.currentTime + i * .4 + .2) } } catch (e) { } };
/* ---- estado global (fuera de la ventana) ---- */
let alarms = MKS.data.get('clk.alarms', []), timer = { end: 0, left: 0, run: false, total: 0 }, sw = { t0: 0, acc: 0, run: false, laps: [] }, lastMin = '';
const saveAl = () => MKS.data.set('clk.alarms', alarms);
setInterval(() => {
  const d = new Date(), m = pad(d.getHours()) + ':' + pad(d.getMinutes());
  if (m != lastMin) { lastMin = m; alarms.filter(a => a.on && a.time == m && (!a.days.length || a.days.includes((d.getDay() + 6) % 7))).forEach(a => { beep(6); MKS.toast('⏰ Alarma: ' + (a.label || m)); MKS.dlg({ title: 'Alarma', icon: 'clock', msg: (a.label || 'Alarma') + '\n' + m }); if (!a.days.length) { a.on = false; saveAl(); MKS.emit('clk') } }) }
  if (timer.run && Date.now() >= timer.end) { timer.run = false; timer.left = 0; beep(8); MKS.toast('⏱ Temporizador terminado'); MKS.dlg({ title: 'Temporizador', icon: 'clock', msg: 'El tiempo terminó.' }); MKS.emit('clk') }
}, 1000);
function open(arg) {
  let tab = arg?.tab || 'cal', view = new Date(), selDay = key(new Date());
  const w = MKS.win({ title: 'Reloj y calendario', icon: 'calendar', w: 520, h: 460 });
  w.bd.innerHTML = '<div class="tbar"><button data-t=cal>Calendario</button><button data-t=alarm>Alarmas</button><button data-t=sw>Cronómetro</button><button data-t=tm>Temporizador</button><button data-t=world>Reloj mundial</button></div><div class="ckb" style="flex:1;overflow:auto;padding:10px 14px"></div>';
  const B = $('.ckb', w.bd), ev = () => MKS.data.get('cal.ev', {});
  const ms = t => { const s = t / 1000; return `${pad(Math.floor(s / 60))}:${pad(Math.floor(s % 60))}.${pad(Math.floor(t % 1000 / 10))}` }, hms = t => { const s = Math.ceil(t / 1000); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}` };
  function draw() {
    $$('.tbar button', w.bd).forEach(b => b.classList.toggle('on', b.dataset.t == tab));
    if (tab == 'cal') {
      const y = view.getFullYear(), m = view.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), today = key(new Date()), E = ev();
      let cells = DIAS.map(d => `<b class="cd">${d}</b>`).join('') + '<i></i>'.repeat(first);
      for (let d = 1; d <= days; d++) { const k = `${y}-${pad(m + 1)}-${pad(d)}`; cells += `<div class="cc${k == today ? ' today' : ''}${k == selDay ? ' selc' : ''}" data-d="${k}">${d}${E[k]?.length ? '<u></u>' : ''}</div>` }
      B.innerHTML = `<div style="display:flex;align-items:center;gap:6px;margin-bottom:8px"><button class="btn" data-n=-12>«</button><button class="btn" data-n=-1>‹</button><b style="flex:1;text-align:center;font-size:16px">${MESES[m]} ${y}</b><button class="btn" data-n=1>›</button><button class="btn" data-n=12>»</button><button class="btn" data-n=0>Hoy</button></div><div class="cgm">${cells}</div><div style="margin-top:10px"><b>Eventos del ${selDay.split('-').reverse().join('/')}</b>${(E[selDay] || []).map((t, i) => `<div class="cev">${esc(t)} <button class="btn" data-del=${i}>✕</button></div>`).join('') || '<div style="color:#778;margin:4px 0">Sin eventos.</div>'}<button class="btn" data-add style="margin-top:6px">Añadir evento…</button></div>`;
    } else if (tab == 'alarm') {
      B.innerHTML = `<div style="margin-bottom:8px"><input type="time" class="at" value="07:00"> <input class="al" placeholder="Etiqueta" style="width:150px"> <button class="btn" data-aa>Añadir alarma</button></div><div><small>Días (vacío = una sola vez): </small>${DIAS.map((d, i) => `<label style="margin-right:6px"><input type="checkbox" class="ad" value="${i}">${d}</label>`).join('')}</div><hr>` + (alarms.map((a, i) => `<div class="cev"><b style="font-size:18px">${a.time}</b> ${esc(a.label || '')} <small>${a.days.length ? a.days.map(d => DIAS[d]).join(' ') : 'una vez'}</small><span style="margin-left:auto"><label><input type="checkbox" data-on=${i}${a.on ? ' checked' : ''}> activa</label> <button class="btn" data-ad=${i}>✕</button></span></div>`).join('') || '<div style="color:#778">No hay alarmas.</div>');
    } else if (tab == 'sw') {
      const t = sw.run ? sw.acc + Date.now() - sw.t0 : sw.acc;
      B.innerHTML = `<div class="big">${ms(t)}</div><div style="text-align:center"><button class="btn" data-s=go>${sw.run ? 'Pausar' : 'Iniciar'}</button> <button class="btn" data-s=lap>Vuelta</button> <button class="btn" data-s=reset>Reiniciar</button></div><div style="margin-top:10px">${sw.laps.map((l, i) => `<div class="cev">Vuelta ${sw.laps.length - i}<b style="margin-left:auto">${ms(l)}</b></div>`).join('')}</div>`;
    } else if (tab == 'tm') {
      const left = timer.run ? Math.max(0, timer.end - Date.now()) : timer.left;
      B.innerHTML = `<div class="big">${hms(left)}</div><div style="text-align:center">${timer.run || timer.left ? '' : '<input type="number" class="th" min="0" value="0" style="width:56px"> h <input type="number" class="tmn" min="0" value="5" style="width:56px"> min <input type="number" class="ts" min="0" value="0" style="width:56px"> s '}<button class="btn" data-m=go>${timer.run ? 'Pausar' : timer.left ? 'Reanudar' : 'Iniciar'}</button> <button class="btn" data-m=reset>Reiniciar</button></div>`;
    } else B.innerHTML = '<div class="cgw">' + ZONES.map(([n, z]) => { const d = new Date(); return `<div class="cev" style="flex-direction:column;align-items:center"><small>${n}</small><b style="font-size:24px">${d.toLocaleTimeString('es-CR', { timeZone: z, hour: '2-digit', minute: '2-digit', hour12: !MKS.set.h24 })}</b><small>${d.toLocaleDateString('es-CR', { timeZone: z, weekday: 'short', day: 'numeric', month: 'short' })}</small></div>` }).join('') + '</div>';
    w.status(new Date().toLocaleDateString('es-CR', { dateStyle: 'full' }), alarms.filter(a => a.on).length + ' alarma(s) activa(s)');
  }
  w.bd.onclick = async e => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; return draw() }
    const d = e.target.dataset;
    if (d.n != null) { const n = +d.n; view = n ? new Date(view.getFullYear(), view.getMonth() + n, 1) : (selDay = key(new Date()), new Date()) } else if (e.target.closest('[data-d]')) selDay = e.target.closest('[data-d]').dataset.d;
    else if (d.add != null) { const t = await MKS.prompt('Descripción del evento:', '', 'Nuevo evento'); if (t) { const E = ev(); (E[selDay] = E[selDay] || []).push(t); MKS.data.set('cal.ev', E) } }
    else if (d.del != null) { const E = ev(); E[selDay].splice(+d.del, 1); MKS.data.set('cal.ev', E) }
    else if (d.aa != null) { alarms.push({ time: $('.at', w.bd).value || '07:00', label: $('.al', w.bd).value, days: $$('.ad:checked', w.bd).map(x => +x.value), on: true }); alarms.sort((a, b) => a.time.localeCompare(b.time)); saveAl(); try { ac = ac || new AudioContext() } catch (e) { } }
    else if (d.ad != null) { alarms.splice(+d.ad, 1); saveAl() } else if (d.on != null) { alarms[+d.on].on = e.target.checked; saveAl() }
    else if (d.s == 'go') { sw.run ? (sw.acc += Date.now() - sw.t0, sw.run = false) : (sw.t0 = Date.now(), sw.run = true) } else if (d.s == 'lap') { if (sw.run) sw.laps.unshift(sw.acc + Date.now() - sw.t0) } else if (d.s == 'reset') sw = { t0: 0, acc: 0, run: false, laps: [] };
    else if (d.m == 'go') { if (timer.run) { timer.left = timer.end - Date.now(); timer.run = false } else { if (!timer.left) { const v = c => +($(c, w.bd)?.value) || 0; timer.left = (v('.th') * 3600 + v('.tmn') * 60 + v('.ts')) * 1000 } if (timer.left > 0) { timer.end = Date.now() + timer.left; timer.run = true; try { ac = ac || new AudioContext() } catch (e) { } } } } else if (d.m == 'reset') timer = { end: 0, left: 0, run: false, total: 0 };
    draw();
  };
  const l1 = MKS.on('clk', () => w.el.isConnected && draw()), l2 = setInterval(() => w.el.isConnected && ['sw', 'tm', 'world'].includes(tab) && draw(), 250);
  const oc = w.close; w.close = async f => { const r = await oc(f); if (r) { MKS.off('clk', l1); clearInterval(l2) } return r };
  w.menu([['Archivo', [['Salir', '', () => w.close()]]], ['Ver', [['Calendario', '', () => { tab = 'cal'; draw() }], ['Alarmas', '', () => { tab = 'alarm'; draw() }], ['Cronómetro', '', () => { tab = 'sw'; draw() }], ['Temporizador', '', () => { tab = 'tm'; draw() }], ['Reloj mundial', '', () => { tab = 'world'; draw() }]]]]);
  w.onarg = a => { if (a.tab) { tab = a.tab; draw() } }; draw(); return w;
}
MKS.app({ id: 'clock', name: 'Reloj y calendario', icon: 'calendar', pin: 9, desktop: 10, single: true, cat: 'Accesorios', open });
})();
