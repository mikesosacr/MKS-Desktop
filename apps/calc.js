/* Calculadora: estándar y científica, memoria, historial, teclado. Usa un analizador propio (sin eval). */
(function () {
const { $, $$, H, esc } = MKS;
/* Analizador recursivo: expr → término → unario → potencia → postfijo → primario */
function calcEval(src, deg = true) {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, ' pi ').replace(/√/g, ' sqrt ').replace(/,/g, '.'); let i = 0;
  const ws = () => { while (s[i] == ' ') i++ }, peek = () => (ws(), s[i]);
  const rad = x => deg ? x * Math.PI / 180 : x, back = x => deg ? x * 180 / Math.PI : x;
  const F = { sin: x => Math.sin(rad(x)), cos: x => Math.cos(rad(x)), tan: x => Math.tan(rad(x)), asin: x => back(Math.asin(x)), acos: x => back(Math.acos(x)), atan: x => back(Math.atan(x)), log: Math.log10, ln: Math.log, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, cbrt: Math.cbrt };
  const fact = n => { if (n < 0 || n != Math.floor(n) || n > 170) throw Error('dom'); let r = 1; for (let k = 2; k <= n; k++) r *= k; return r };
  function expr() { let v = term(); for (; ;) { const c = peek(); if (c == '+') { i++; v += term() } else if (c == '-') { i++; v -= term() } else return v } }
  function term() { let v = unary(); for (; ;) { const c = peek(); if (c == '*') { i++; v *= unary() } else if (c == '/') { i++; v /= unary() } else if (c == 'm' && s.startsWith('mod', i)) { i += 3; v %= unary() } else return v } }
  function unary() { const c = peek(); if (c == '-') { i++; return -unary() } if (c == '+') { i++; return unary() } return pow() }
  function pow() { const b = post(); if (peek() == '^') { i++; return Math.pow(b, unary()) } return b }
  function post() { let v = prim(); for (; ;) { const c = peek(); if (c == '!') { i++; v = fact(v) } else if (c == '%') { i++; v /= 100 } else return v } }
  function prim() {
    const c = peek();
    if (c == '(') { i++; const v = expr(); if (peek() != ')') throw Error('par'); i++; return v }
    let m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(s.slice(i)); if (m && c != 'e') { i += m[0].length; return parseFloat(m[0]) }
    m = /^[a-z]+/i.exec(s.slice(i)); if (m) { const n = m[0].toLowerCase(); i += n.length; if (n == 'pi') return Math.PI; if (n == 'e') return Math.E; if (F[n]) { const a = peek() == '(' ? prim() : unary(); return F[n](a) } throw Error('fn') }
    throw Error('sintaxis');
  }
  const r = expr(); if (peek()) throw Error('sintaxis'); if (!isFinite(r)) throw Error('Error matemático'); return r;
}
MKS.calcEval = calcEval;
const fmt = n => { if (Math.abs(n) >= 1e15 || (Math.abs(n) < 1e-9 && n != 0)) return n.toExponential(8).replace(/\.?0+e/, 'e'); return String(+n.toPrecision(14)) };
function open() {
  let ex = '', res = '0', mem = 0, deg = true, sci = false, hist = MKS.data.get('calc.hist', []), fresh = false;
  const w = MKS.win({ title: 'Calculadora', icon: 'calculator', w: 290, h: 400 });
  w.bd.innerHTML = '<div class="cdisp"><small class="cex"></small><div class="cres">0</div></div><div class="cmem"></div><div class="cgrid"></div><div class="chist" hidden></div>';
  const EX = $('.cex', w.bd), RS = $('.cres', w.bd), G = $('.cgrid', w.bd), HI = $('.chist', w.bd), ME = $('.cmem', w.bd);
  ME.innerHTML = ['MC', 'MR', 'M+', 'M-', 'MS'].map(k => `<button data-k="${k}">${k}</button>`).join('');
  const STD = ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '±', '0', '.', '='];
  const SCI = ['sin(', 'cos(', 'tan(', 'DEG', 'asin(', 'acos(', 'atan(', 'π', 'log(', 'ln(', '√(', 'e', '(', ')', '^', '!', 'x²', '1/x', 'abs(', 'mod'];
  const build = () => { G.className = 'cgrid' + (sci ? ' sci' : ''); G.innerHTML = (sci ? SCI.map(k => `<button data-k="${k}" class="fn">${k == 'DEG' ? (deg ? 'DEG' : 'RAD') : k}</button>`).join('') : '') + STD.map(k => `<button data-k="${k}"${k == '=' ? ' class="eq"' : /[÷×\-+]/.test(k) ? ' class="op"' : ''}>${k}</button>`).join('') };
  const show = () => { EX.textContent = ex || ' '; RS.textContent = res; RS.style.fontSize = res.length > 14 ? '20px' : res.length > 10 ? '26px' : '34px'; w.status(sci ? 'Científica' : 'Estándar', sci ? (deg ? 'Grados' : 'Radianes') : '', mem ? 'Memoria: ' + fmt(mem) : '') };
  const live = () => { try { res = ex ? fmt(calcEval(ex, deg)) : '0' } catch (e) { /* expresión incompleta: conserva el último resultado */ } };
  function equals() { if (!ex) return; try { const v = fmt(calcEval(ex, deg)); hist.unshift({ e: ex, r: v }); hist = hist.slice(0, 60); MKS.data.set('calc.hist', hist); res = v; ex = v; fresh = true; drawHist() } catch (e) { res = 'Error'; ex = ''; fresh = true } show() }
  function press(k) {
    if (k == 'C') { ex = ''; res = '0' } else if (k == '⌫') { ex = ex.slice(0, -1); live(); if (!ex) res = '0' } else if (k == '=') return equals();
    else if (k == '±') { ex = ex.startsWith('-') ? ex.slice(1) : '-' + ex; live() }
    else if (k == 'DEG') { deg = !deg; build(); live() }
    else if (k == 'x²') { ex += '^2'; live() } else if (k == '1/x') { ex = '1/(' + (ex || '0') + ')'; live() }
    else if (['MC', 'MR', 'M+', 'M-', 'MS'].includes(k)) { let v = 0; try { v = ex ? calcEval(ex, deg) : parseFloat(res) || 0 } catch (e) { } if (k == 'MC') mem = 0; else if (k == 'MR') { ex += fmt(mem); live() } else if (k == 'M+') mem += v; else if (k == 'M-') mem -= v; else mem = v }
    else { if (fresh && /^[\d.π(]|^[a-z√]/.test(k)) ex = ''; ex += k == 'mod' ? ' mod ' : k; live() }
    if (k != '=') fresh = false; show();
  }
  function drawHist() { HI.innerHTML = hist.length ? hist.map((h, i) => `<div data-i="${i}"><small>${esc(h.e)} =</small><b>${esc(h.r)}</b></div>`).join('') : '<i class="empty" style="padding:12px">Sin historial</i>' }
  const setSci = v => { sci = v; build(); w.el.style.width = (v ? 400 : 290) + 'px'; w.el.style.height = (v ? 470 : 400) + 'px'; show() };
  const showHist = () => { HI.hidden = !HI.hidden; G.hidden = ME.hidden = !HI.hidden };
  w.bd.onclick = e => { const b = e.target.closest('button[data-k]'); if (b) return press(b.dataset.k); const h = e.target.closest('[data-i]'); if (h) { ex = hist[+h.dataset.i].r; res = ex; fresh = true; showHist(); show() } };
  w.el.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return; const k = e.key;
    if (/^[0-9.()+\-^!%]$/.test(k)) press(k); else if (k == '*') press('×'); else if (k == '/') press('÷'); else if (k == ',') press('.');
    else if (k == 'Enter' || k == '=') press('='); else if (k == 'Backspace') press('⌫'); else if (k == 'Escape' || k == 'Delete') press('C'); else return;
    e.preventDefault();
  });
  w.menu([['Ver', [['Estándar', '', () => setSci(false), () => ({ check: !sci })], ['Científica', '', () => setSci(true), () => ({ check: sci })], '-', ['Historial', '', showHist, () => ({ check: !HI.hidden })]]],
  ['Edición', [['Copiar resultado', 'Ctrl+C', () => navigator.clipboard?.writeText(res).then(() => MKS.toast('Resultado copiado'), () => MKS.toast('El navegador bloqueó el portapapeles'))], ['Pegar expresión', 'Ctrl+V', async () => { try { ex += (await navigator.clipboard.readText()).trim(); live(); show() } catch (e) { MKS.toast('El navegador bloqueó el portapapeles') } }], '-', ['Borrar historial', '', () => { hist = []; MKS.data.set('calc.hist', []); drawHist() }]]],
  ['Ayuda', [['Funciones disponibles', '', () => MKS.alert('Operadores: + − × ÷ ^ % ! mod\nFunciones: sin cos tan asin acos atan log ln √ abs exp\nConstantes: π e\nEl teclado funciona: números, + - * / Enter, Retroceso y Esc.')]]]]);
  w.el.addEventListener('keydown', e => { if (e.ctrlKey && e.key == 'c') navigator.clipboard?.writeText(res) });
  build(); drawHist(); show(); w.el.focus(); return w;
}
MKS.app({ id: 'calc', name: 'Calculadora', icon: 'calculator', pin: 4, desktop: 5, cat: 'Accesorios', open });
})();
