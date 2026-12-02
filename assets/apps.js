/* MKS_APPS_V1 — Apps del escritorio de referencia conectadas al backend real.
 *
 *   - Bloc de notas: abre y guarda archivos reales del servidor mediante la
 *     API (action=write), no un almacenamiento local.
 *   - Calculadora: operativa, con teclado.
 *   - Abrir con: el Explorador ofrece estas apps para abrir un archivo.
 */
(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  function escapeHtml(value) {
    const amp = String.fromCharCode(38);
    const lt = String.fromCharCode(60);
    const gt = String.fromCharCode(62);
    const quote = String.fromCharCode(34);
    const apostrophe = String.fromCharCode(39);
    const entities = {
      '&': amp + 'amp;', '<': lt + 'lt;', '>': gt + 'gt;',
      '"': quote + 'quot;', "'": apostrophe + '#39;',
    };
    return String(value).replace(/[&<>"']/g, (character) => entities[character]);
  }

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

  async function action(payload) {
    return api('/api/fs/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  function toast(message, type) {
    if (window.mksAeroToast) window.mksAeroToast(message, type || 'success');
  }

  /* --------------------------- Bloc de notas --------------------------- */

  async function readFile(path) {
    const response = await api('/api/fs/file?path=' + encodeURIComponent(path));
    if (typeof response === 'string') return response;
    if (response && typeof response.content === 'string') return response.content;
    if (response && typeof response.text === 'string') return response.text;
    throw new Error('El servidor no devolvio el contenido del archivo.');
  }

  async function notepad(path, name) {
    const title = (name || 'Sin título') + ' - Bloc de notas';
    if (typeof openApp !== 'function') return;
    const key = 'notepad-' + String(path || 'nuevo').replace(/[^a-z0-9]+/gi, '-');
    const spec = {
      title: title,
      icon: "<img class='mks-app-icon' src='/icons/aero-glass/system/notepad.svg' alt=''>",
      toolbar: 'Bloc de notas · guarda en el servidor',
      body: '<div class="mks-notepad"><textarea class="mks-notepad-area" spellcheck="false"></textarea><div class="mks-notepad-status">Cargando…</div></div>',
    };
    // Se registra como app dinamica reutilizando el motor de ventanas de MKS.
    if (!window.mksDynamicApps) window.mksDynamicApps = {};
    window.mksDynamicApps[key] = spec;
    openApp('dynamic:' + key);
    const target = document.getElementById('win-dynamic-' + key);
    if (!target) return;
    const area = $('.mks-notepad-area', target);
    const status = $('.mks-notepad-status', target);
    if (!area) return;
    if (!path) {
      area.value = '';
      status.textContent = 'Archivo nuevo · guardá con Ctrl+S';
      return;
    }
    try {
      area.value = await readFile(path);
      status.textContent = path;
    } catch (error) {
      status.textContent = 'No se pudo abrir: ' + error.message;
    }
    area.addEventListener('input', () => { status.textContent = 'Modificado sin guardar · Ctrl+S'; });
    target.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        save();
      }
    });
    async function save() {
      if (!path) { toast('El archivo necesita una ruta del servidor.', 'error'); return; }
      try {
        await action({ action: 'write', path: path, content: area.value });
        status.textContent = 'Guardado · ' + path;
        toast('«' + (name || path) + '» se guardó en el servidor.');
      } catch (error) {
        status.textContent = 'No se pudo guardar: ' + error.message;
        toast('No se pudo guardar: ' + error.message, 'error');
      }
    }
  }

  /* --------------------------- Calculadora --------------------------- */

  function calculator() {
    if (typeof openApp !== 'function') return;
    const key = 'calculator';
    const spec = {
      title: 'Calculadora',
      icon: "<img class='mks-app-icon' src='/icons/aero-glass/system/calculator.svg' alt=''>",
      toolbar: 'Calculadora',
      body: '<div class="mks-calc"><div class="mks-calc-display">0</div><div class="mks-calc-keys">' +
        ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', '⌫', '='].map((key) => '<button type="button">' + key + '</button>').join('') +
        '</div></div>',
    };
    if (!window.mksDynamicApps) window.mksDynamicApps = {};
    window.mksDynamicApps[key] = spec;
    openApp('dynamic:' + key);
    const target = document.getElementById('win-dynamic-calculator');
    if (!target) return;
    const display = $('.mks-calc-display', target);
    let expression = '';
    const update = () => { display.textContent = expression || '0'; };
    const compute = () => {
      try {
        const normalized = expression.replace(/×/g, '*').replace(/÷/g, '/');
        if (!/^[\d+\-*/.() ]+$/.test(normalized)) return 'Error';
        const value = Function('"use strict";return (' + normalized + ')')();
        if (typeof value !== 'number' || !isFinite(value)) return 'Error';
        return String(Math.round(value * 1e10) / 1e10);
      } catch (error) {
        return 'Error';
      }
    };
    target.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const pressed = button.textContent;
      if (pressed === 'C') expression = '';
      else if (pressed === '⌫') expression = expression.slice(0, -1);
      else if (pressed === '=') expression = compute();
      else expression = (expression === 'Error' ? '' : expression) + pressed;
      update();
    });
    target.addEventListener('keydown', (event) => {
      const key = event.key;
      if (/^[0-9.+\-*/()]$/.test(key)) { expression += key; update(); }
      else if (key === 'Enter') { expression = compute(); update(); }
      else if (key === 'Backspace') { expression = expression.slice(0, -1); update(); }
      else if (key === 'Escape') { expression = ''; update(); }
    });
    update();
  }

  /* --------------------- Abrir con (Explorador) --------------------- */

  const OPEN_WITH = [
    { id: 'notepad', label: 'Bloc de notas', icon: 'system/notepad.svg', accepts: function (name) { return /\.(txt|md|log|csv|json|js|css|html|conf|service|sh|py)$/i.test(name || ''); } },
    { id: 'calculator', label: 'Calculadora', icon: 'system/calculator.svg', accepts: function () { return false; } },
  ];

  async function openWith(entry) {
    if (!entry) return;
    if (entry.is_dir) {
      toast('Las carpetas se abren en el Explorador.', 'info');
      return;
    }
    const app = OPEN_WITH.find((item) => item.accepts(entry.name));
    if (app && app.id === 'notepad') {
      await notepad(entry.path, entry.name);
      return;
    }
    if (app && app.id === 'calculator') {
      calculator();
      return;
    }
    toast('No hay una aplicación instalada para abrir «' + entry.name + '».', 'info');
  }

  window.mksApps = { notepad, calculator, openWith, readFile, action, OPEN_WITH };
})();
