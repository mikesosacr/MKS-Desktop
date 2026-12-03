/* Terminal: línea de comandos sobre el sistema de archivos virtual */
(function () {
const { $, $$, H, esc, fs: FS } = MKS;
function open(arg) {
  let cwd = arg?.cwd && FS.isDir(arg.cwd) ? arg.cwd : '/Documentos', hist = MKS.data.get('term.hist', []), hi = hist.length, t0 = Date.now();
  const w = MKS.win({ title: 'Terminal', icon: 'terminal', w: 640, h: 400 });
  w.bd.style.background = '#0c1624'; w.bd.innerHTML = '<div class="tm"><div class="tout"></div><div class="tin"><span class="tp"></span><input spellcheck="false" autocomplete="off"></div></div>';
  const OUT = $('.tout', w.bd), IN = $('input', w.bd), PS = $('.tp', w.bd), TM = $('.tm', w.bd);
  const prompt = () => PS.textContent = `${MKS.set.user.toLowerCase().replace(/\s/g, '')}@mks:${cwd == '/' ? '/' : cwd}$ `;
  const print = (s = '', cls = '') => { const d = H('div', cls, OUT); d.textContent = s; TM.scrollTop = TM.scrollHeight };
  const abs = p => { if (!p) return cwd; if (p == '~') return '/Documentos'; const parts = p.startsWith('/') ? [] : FS.parts(cwd); p.split('/').forEach(s => { if (s == '..') parts.pop(); else if (s && s != '.') parts.push(s) }); return '/' + parts.join('/') };
  const args = line => (line.match(/"[^"]*"|'[^']*'|\S+/g) || []).map(a => a.replace(/^["']|["']$/g, ''));
  const need = (p, dir) => { const n = FS.get(p); if (!n) throw Error(`${FS.base(p) || p}: no existe`); if (dir === true && n.k != 'd') throw Error(`${FS.base(p)}: no es una carpeta`); if (dir === false && n.k == 'd') throw Error(`${FS.base(p)}: es una carpeta`); return n };
  const tree = (p, pre = '') => FS.list(p).flatMap((n, i, a) => { const last = i == a.length - 1, c = FS.join(p, n); return [pre + (last ? '└── ' : '├── ') + n, ...(FS.isDir(c) ? tree(c, pre + (last ? '    ' : '│   ')) : [])] });
  const CMDS = {
    help: () => 'Comandos: ' + Object.keys(CMDS).sort().join('  ') + '\nUsa «man <comando>» para ver su uso. Redirección: echo hola > archivo.txt (o >> para añadir).',
    man: ([c]) => ({ ls: 'ls [-l] [ruta]  lista el contenido', cd: 'cd [ruta]  cambia de carpeta (~ = /Documentos)', cat: 'cat archivo...  muestra archivos de texto', echo: 'echo texto [> archivo]  imprime o escribe', mkdir: 'mkdir carpeta...', touch: 'touch archivo...', rm: 'rm [-r] ruta...  envía a la papelera', mv: 'mv origen destino', cp: 'cp origen destino', open: 'open ruta  abre con la app asociada', run: 'run app  inicia una app (ver «apps»)', grep: 'grep texto archivo...', find: 'find nombre  busca por nombre en todo el sistema', calc: 'calc 2+2*3  evalúa una expresión', curl: 'curl url  descarga texto (el sitio debe permitir CORS)', kill: 'kill id  cierra una ventana (ver «ps»)' }[c] || (c ? 'Sin manual para ' + c : 'Uso: man <comando>')),
    echo: a => a.join(' '),
    pwd: () => cwd, whoami: () => MKS.set.user, date: () => new Date().toLocaleString('es-CR', { dateStyle: 'full', timeStyle: 'medium' }), clear: () => { OUT.innerHTML = ''; return null },
    uname: () => 'MKS Desktop 1.0 (' + navigator.platform + ')', uptime: () => 'activo hace ' + Math.round((Date.now() - t0) / 1000) + ' s en esta terminal',
    ls: a => { const l = a.includes('-l'), p = abs(a.filter(x => x[0] != '-')[0]), n = need(p); if (n.k == 'f') return FS.base(p); const ns = FS.list(p); return l ? ns.map(x => { const c = FS.get(FS.join(p, x)); return `${c.k == 'd' ? 'd' : '-'}  ${MKS.fmtSize(FS.size(c)).padStart(9)}  ${MKS.fmtDate(c.m)}  ${x}${c.k == 'd' ? '/' : ''}` }).join('\n') : ns.map(x => x + (FS.isDir(FS.join(p, x)) ? '/' : '')).join('   ') },
    cd: ([p]) => { const t = abs(p || '~'); need(t, true); cwd = t; prompt(); return null },
    cat: async a => { let o = []; for (const f of a) { const p = abs(f); need(p, false); o.push(await FS.text(p)) } return o.join('\n') },
    mkdir: a => { a.forEach(n => { const p = abs(n); if (FS.exists(p)) throw Error(n + ': ya existe'); FS.mkdir(FS.dir(p), FS.base(p)) }); return null },
    touch: a => { a.forEach(n => { const p = abs(n); if (!FS.exists(p)) FS.write(p, '') }); return null },
    rm: a => { const r = a.includes('-r'); a.filter(x => x[0] != '-').forEach(n => { const p = abs(n), nd = need(p); if (nd.k == 'd' && !r) throw Error(n + ': es una carpeta (usa -r)'); if (!FS.trash(p)) throw Error(n + ': no se puede eliminar') }); return null },
    mv: ([s, d]) => { const p = abs(s); need(p); let t = abs(d); if (FS.isDir(t)) { if (!FS.move(p, t)) throw Error('no se pudo mover') } else { const dir = FS.dir(t); if (!FS.move(p, dir)) throw Error('no se pudo mover'); FS.rename(FS.join(dir, FS.base(p)), FS.base(t)) } return null },
    cp: ([s, d]) => { const p = abs(s); need(p); let t = abs(d); if (FS.isDir(t)) { if (!FS.copy(p, t)) throw Error('no se pudo copiar') } else { const dir = FS.dir(t), c = FS.copy(p, dir); if (!c) throw Error('no se pudo copiar'); FS.rename(c, FS.base(t)) } return null },
    tree: ([p]) => { const t = abs(p); need(t, true); return (t == '/' ? '/' : FS.base(t)) + '\n' + tree(t).join('\n') },
    wc: async ([f]) => { const p = abs(f); need(p, false); const s = await FS.text(p); return `${s.split('\n').length} líneas  ${s.split(/\s+/).filter(Boolean).length} palabras  ${s.length} caracteres  ${f}` },
    head: async ([f, n = 10]) => (await FS.text(need(abs(f), false) && abs(f))).split('\n').slice(0, +n).join('\n'), tail: async ([f, n = 10]) => (await FS.text(need(abs(f), false) && abs(f))).split('\n').slice(-n).join('\n'),
    grep: async ([q, ...fs]) => { const o = []; for (const f of fs) { const p = abs(f); need(p, false); (await FS.text(p)).split('\n').forEach((l, i) => l.toLowerCase().includes(q.toLowerCase()) && o.push(`${f}:${i + 1}: ${l}`)) } return o.join('\n') || '(sin coincidencias)' },
    find: ([q]) => { const o = []; (function walk(p) { FS.list(p).forEach(n => { const c = FS.join(p, n); if (n.toLowerCase().includes(q.toLowerCase())) o.push(c); if (FS.isDir(c) && c != '/Papelera') walk(c) }) })('/'); return o.join('\n') || '(sin resultados)' },
    df: () => { const s = FS.size(FS.root); return `Sistema de archivos virtual: ${MKS.fmtSize(s)} usados` + (FS.volatile ? ' (sin guardado permanente)' : ' (guardado en IndexedDB)') },
    open: ([p]) => { const t = abs(p); need(t); MKS.open(t); return null },
    apps: () => Object.values(MKS.apps).map(a => `${a.id.padEnd(12)} ${a.name}`).join('\n'),
    run: ([id, ...r]) => { if (!MKS.apps[id]) throw Error('app desconocida: ' + id + ' (usa «apps»)'); MKS.launch(id, r[0] ? { path: abs(r[0]), cwd } : undefined); return null },
    ps: () => MKS.wins.map(x => `${x.id.slice(-6).padEnd(8)} ${String(x.app || '?').padEnd(12)} ${x.title()}`).join('\n') || '(sin ventanas)',
    kill: ([id]) => { const x = MKS.wins.find(y => y.id.endsWith(id)); if (!x) throw Error('no hay ventana con id ' + id); x.close(true); return null },
    calc: a => String(+MKS.calcEval(a.join(' ')).toPrecision(14)),
    history: () => hist.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n'),
    neofetch: () => `${MKS.set.user}@mks\n----------------\nSO: MKS Desktop 1.0\nNavegador: ${navigator.userAgent.split(' ').slice(-2).join(' ')}\nNúcleos: ${navigator.hardwareConcurrency || '?'}\nPantalla: ${innerWidth}×${innerHeight}\nVentanas: ${MKS.wins.length}\nArchivos: ${MKS.fmtSize(FS.size(FS.root))}`,
    curl: async ([u]) => { try { const r = await fetch(u); return (await r.text()).slice(0, 4000) } catch (e) { throw Error('no se pudo descargar (¿CORS o sin conexión?)') } },
    exit: () => { w.close(); return null }
  };
  async function exec(line) {
    let target = null, append = false; const m = line.match(/^(.*?)\s*(>>?)\s*(\S+)\s*$/); if (m) { line = m[1]; append = m[2] == '>>'; target = abs(m[3]) }
    const a = args(line), c = a.shift(); if (!c) return;
    if (!CMDS[c]) return print(`${c}: comando no encontrado. Escribe «help».`, 'terr');
    try { const r = await CMDS[c](a); if (r == null) return; if (target) { const prev = append && FS.exists(target) ? await FS.text(target) : ''; FS.write(target, prev + r + (append ? '\n' : '')); } else print(r) } catch (e) { print(c + ': ' + e.message, 'terr') }
  }
  function complete() {
    const v = IN.value, parts = v.split(' '), last = parts.pop(), dirTxt = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : '', base = last.slice(dirTxt.length);
    const pool = !parts.length ? Object.keys(CMDS) : FS.list(abs(dirTxt || '.')).map(n => n + (FS.isDir(FS.join(abs(dirTxt || '.'), n)) ? '/' : ''));
    const hit = pool.filter(x => x.toLowerCase().startsWith(base.toLowerCase())); if (hit.length == 1) IN.value = [...parts, dirTxt + hit[0] + (parts.length || hit[0].endsWith('/') ? '' : ' ')].join(' '); else if (hit.length > 1) print(hit.join('   '));
  }
  IN.onkeydown = async e => {
    if (e.key == 'Enter') { const l = IN.value.trim(); print(PS.textContent + IN.value, 'tcmd'); IN.value = ''; if (l) { hist.push(l); hist = hist.slice(-100); MKS.data.set('term.hist', hist) } hi = hist.length; await exec(l); prompt() }
    else if (e.key == 'ArrowUp') { e.preventDefault(); if (hi > 0) IN.value = hist[--hi] } else if (e.key == 'ArrowDown') { e.preventDefault(); IN.value = hi < hist.length - 1 ? hist[++hi] : (hi = hist.length, '') }
    else if (e.key == 'Tab') { e.preventDefault(); complete() } else if (e.key == 'l' && e.ctrlKey) { e.preventDefault(); OUT.innerHTML = '' }
  };
  TM.onclick = () => { if (!getSelection().toString()) IN.focus() };
  w.menu([['Terminal', [['Limpiar pantalla', 'Ctrl+L', () => OUT.innerHTML = ''], ['Borrar historial de comandos', '', () => { hist = []; hi = 0; MKS.data.set('term.hist', []) }], '-', ['Cerrar', '', () => w.close()]]], ['Ayuda', [['Lista de comandos', '', () => { print(CMDS.help()) }]]]]);
  print('MKS Terminal — escribe «help» para ver los comandos.'); prompt(); IN.focus(); return w;
}
MKS.app({ id: 'terminal', name: 'Terminal', icon: 'terminal', pin: 8, desktop: 9, cat: 'Sistema', open });
})();
