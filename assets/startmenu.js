/* MKS_STARTMENU_SEARCH_V1
 * Búsqueda real del menú Inicio: aplicaciones, lugares, archivos del servidor
 * y ajustes del Panel de control, integrada con el backend /api/fs/search.
 */
(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  const APPS = [
    { id: 'files', name: 'Explorador de archivos', icon: 'folderDesktop', category: 'Archivos' },
    { id: 'system', name: 'Equipo', icon: 'system', category: 'Sistema' },
    { id: 'monitor', name: 'Monitor del sistema', icon: 'monitor', category: 'Sistema' },
    { id: 'terminal', name: 'Terminal Linux', icon: 'terminal', category: 'Sistema' },
    { id: 'network', name: 'Conexiones de red', icon: 'network', category: 'Sistema' },
    { id: 'audio', name: 'Volumen', icon: 'audio', category: 'Sistema' },
    { id: 'trash', name: 'Papelera de reciclaje', icon: 'trash', category: 'Archivos' },
    { id: 'settings', name: 'Panel de control', icon: 'settings', category: 'Sistema' },
    { id: 'about', name: 'Acerca de MKS Desktop', icon: 'about', category: 'Sistema' },
  ];

  // Apps del escritorio de referencia, conectadas al backend real.
  const REFERENCE_APPS = [
    { id: 'reference:notepad', name: 'Bloc de notas', icon: 'notepad', category: 'Aplicaciones' },
    { id: 'reference:calculator', name: 'Calculadora', icon: 'calculator', category: 'Aplicaciones' },
  ];

  const BASE_PLACES = [
    { label: 'Carpeta personal', path: '/home/ubuntu', icon: 'folder' },
    { label: 'Escritorio', path: '/home/ubuntu/Escritorio', icon: 'folderDesktop' },
    { label: 'Documentos', path: '/home/ubuntu/Documentos', icon: 'folderDocuments' },
    { label: 'Descargas', path: '/home/ubuntu/Descargas', icon: 'folderDownloads' },
    { label: 'Imágenes', path: '/home/ubuntu/Imágenes', icon: 'folderPictures' },
    { label: 'Proyectos', path: '/home/ubuntu/mks-desktop', icon: 'folderCode' },
  ];
  // Los lugares se validan contra el disco real: solo se ofrecen los que existen.
  let PLACES = BASE_PLACES.filter((place) => place.path === '/home/ubuntu');
  let placesLoaded = false;
  let APPS_SYSTEM = [];
  let appsLoaded = false;

  async function loadSystemApps() {
    if (appsLoaded) return;
    appsLoaded = true;
    try {
      const response = await fetch('/api/system/apps', { cache: 'no-store', credentials: 'same-origin' });
      const text = await response.text().catch(() => '');
      if (!response.ok) return;
      const data = JSON.parse(text || '{}');
      APPS_SYSTEM = Array.isArray(data.apps) ? data.apps : [];
    } catch (error) {
      APPS_SYSTEM = [];
    }
  }

  function searchSystemApps(query) {
    const needle = query.toLocaleLowerCase('es');
    return APPS_SYSTEM.filter((app) => app.name.toLocaleLowerCase('es').includes(needle));
  }

  async function loadPlaces() {
    if (placesLoaded) return;
    placesLoaded = true;
    try {
      const response = await fetch('/api/fs/list?path=' + encodeURIComponent('/home/ubuntu'), { cache: 'no-store', credentials: 'same-origin' });
      const text = await response.text().catch(() => '');
      if (!response.ok) return;
      const data = JSON.parse(text || '{}');
      const existing = new Set((data.entries || []).filter((entry) => entry.is_dir).map((entry) => entry.path));
      PLACES = BASE_PLACES.filter((place) => place.path === '/home/ubuntu' || existing.has(place.path));
    } catch (error) {
      PLACES = BASE_PLACES.filter((place) => place.path === '/home/ubuntu');
    }
  }

  const SETTINGS_ITEMS = [
    { label: 'Fondo del escritorio', hint: 'Panel de control · Apariencia' },
    { label: 'Efectos y animaciones', hint: 'Panel de control · Apariencia' },
    { label: 'Barra de tareas', hint: 'Panel de control · Barra de tareas' },
    { label: 'Reloj', hint: 'Panel de control · Barra de tareas' },
    { label: 'Iconos del escritorio', hint: 'Panel de control · Apariencia' },
    { label: 'Vista del Explorador', hint: 'Panel de control · Explorador' },
    { label: 'Archivos ocultos', hint: 'Panel de control · Explorador' },
    { label: 'Orden del Explorador', hint: 'Panel de control · Explorador' },
  ];

  const state = {
    query: '',
    results: [],
    active: -1,
    timer: null,
    request: 0,
  };

  function escapeHtml(value) {
    const amp = String.fromCharCode(38);
    const lt = String.fromCharCode(60);
    const gt = String.fromCharCode(62);
    const quote = String.fromCharCode(34);
    const apostrophe = String.fromCharCode(39);
    const entities = {
      '&': amp + 'amp;', '<': lt + 'lt;', '>': gt + 'gt;', '"': quote + 'quot;', "'": apostrophe + '#39;',
    };
    return String(value).replace(/[&<>"']/g, (character) => entities[character]);
  }

  function resultsBox() {
    let box = $('#mksStartResults');
    if (!box) {
      box = document.createElement('div');
      box.id = 'mksStartResults';
      box.className = 'mks-start-results';
      box.setAttribute('role', 'listbox');
      box.hidden = true;
      const search = $('.start-search');
      if (search && search.parentNode) search.parentNode.insertBefore(box, search.nextSibling);
    }
    return box;
  }

  function hideResults() {
    state.results = [];
    state.active = -1;
    const box = $('#mksStartResults');
    if (box) { box.hidden = true; box.innerHTML = ''; }
  }

  function searchApps(query) {
    const needle = query.toLocaleLowerCase('es');
    return APPS.filter((app) => app.name.toLocaleLowerCase('es').includes(needle));
  }

  function searchPlaces(query) {
    const needle = query.toLocaleLowerCase('es');
    return PLACES.filter((place) => place.label.toLocaleLowerCase('es').includes(needle));
  }

  function searchSettings(query) {
    const needle = query.toLocaleLowerCase('es');
    return SETTINGS_ITEMS.filter((item) => item.label.toLocaleLowerCase('es').includes(needle));
  }

  async function searchFiles(query) {
    const results = [];
    for (const place of [{ path: '/home/ubuntu', label: 'Carpeta personal' }]) {
      try {
        const response = await fetch('/api/fs/search?path=' + encodeURIComponent(place.path) +
          '&q=' + encodeURIComponent(query), { cache: 'no-store', credentials: 'same-origin' });
        if (!response.ok) continue;
        const data = await response.json();
        (data.results || []).slice(0, 12).forEach((item) => results.push(item));
      } catch (error) {
        // La búsqueda de archivos es complementaria: si falla, se muestran apps y lugares.
      }
    }
    return results;
  }

  function openResult(result) {
    hideResults();
    const input = $('#startSearch');
    if (input) input.value = '';
    $('#startmenu')?.classList.remove('open');
    if (result.kind === 'app') {
      if (result.app.id.startsWith('reference:')) {
        const which = result.app.id.slice('reference:'.length);
        if (which === 'notepad') window.mksApps.notepad('', 'Sin título');
        else if (which === 'calculator') window.mksApps.calculator();
        return;
      }
      openApp(result.app.id);
      return;
    }
    if (result.kind === 'system-app') {
      openSystemApp(result.app);
      return;
    }
    if (result.kind === 'place' || result.kind === 'file') {
      openApp('files');
      window.dispatchEvent(new CustomEvent('mks:explorer-navigate', {
        detail: result.kind === 'place' ? result.path : (result.is_dir ? result.path : parentOf(result.path)),
      }));
      return;
    }
    if (result.kind === 'setting') {
      openApp('settings');
      if (window.mksAeroToast) window.mksAeroToast('Abrí el Panel de control: ' + result.hint + '.');
    }
  }

  async function openSystemApp(app) {
    if (app.terminal) {
      // Las aplicaciones de consola se ejecutan en la Terminal Linux real.
      window.dispatchEvent(new CustomEvent('mks:open-terminal'));
      window.dispatchEvent(new CustomEvent('mks:terminal-command', { detail: app.exec }));
      return;
    }
    // Las aplicaciones graficas se lanzan en la sesion virtual del servidor
    // (DISPLAY :99) y se manejan desde la ventana Navegador.
    const desktopFile = String(app.desktop_file || '').split('/').pop() || '';
    if (!desktopFile) {
      if (window.mksAeroToast) window.mksAeroToast('No se pudo identificar la entrada de la aplicación.', 'error');
      return;
    }
    if (window.mksAeroToast) window.mksAeroToast('Abriendo «' + app.name + '» en la sesión gráfica del servidor…', 'info');
    try {
      const response = await fetch('/apps/launch', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ desktop_file: desktopFile }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        if (window.mksAeroToast) window.mksAeroToast(data.error || 'No se pudo abrir la aplicación.', 'error');
        return;
      }
      if (typeof openApp === 'function') openApp('browser');
      if (window.mksAeroToast) window.mksAeroToast('«' + (data.name || app.name) + '» está abierto. Manejalo en la ventana Navegador.', 'success');
    } catch (error) {
      if (window.mksAeroToast) window.mksAeroToast('No se pudo abrir la aplicación: ' + error.message, 'error');
    }
  }

  function parentOf(path) {
    const parts = String(path).split('/');
    parts.pop();
    return parts.join('/') || '/';
  }

  // Iconos reales de los programas instalados por el servidor.
  // Si el archivo no existe, se recurre al icono propio de MKS.
  function appIconUrl(app, fallback) {
    const name = String((app && app.icon) || '').trim();
    if (!name) return window.mksIcon ? window.mksIcon(fallback, 'folder') : '/icons/aero-glass/folders/folder.svg';
    return '/icons/app/' + encodeURIComponent(name);
  }

  function fallbackIcons(box, fallbackByKind) {
    if (!box) return;
    box.querySelectorAll('img[data-fallback]').forEach((image) => {
      image.onerror = () => {
        image.onerror = null;
        image.src = window.mksIcon ? window.mksIcon(image.dataset.fallback, 'settings') : '/icons/aero-glass/system/control-panel.svg';
      };
      if (image.complete && image.naturalWidth === 0) image.onerror();
    });
  }

  function render() {
    const box = resultsBox();
    const query = state.query;
    if (!query.trim()) { hideResults(); return; }
    const reference = REFERENCE_APPS.filter((app) => !query.trim() || app.name.toLowerCase().includes(query.toLowerCase()));
    const apps = searchApps(query).concat(reference).map((app) => ({ kind: 'app', app, label: app.name, icon: app.icon, hint: app.category }));
    const places = searchPlaces(query).map((place) => ({ kind: 'place', label: place.label, icon: place.icon, hint: place.path, path: place.path }));
    const settings = searchSettings(query).map((item) => ({ kind: 'setting', label: item.label, icon: 'settings', hint: item.hint }));
    const systemApps = searchSystemApps(query).map((app) => ({
      kind: 'system-app',
      app,
      label: app.name,
      icon: app.terminal ? 'terminal' : 'settings',
      iconUrl: appIconUrl(app, app.terminal ? 'terminal' : 'settings'),
      iconFallback: app.terminal ? 'terminal' : 'settings',
      hint: app.terminal ? 'Se abre en la Terminal' : 'Aplicación gráfica del servidor',
    }));
    const files = state.files.map((file) => ({
      kind: 'file',
      label: file.name,
      icon: file.is_dir ? 'folder.svg' : 'file.svg',
      hint: file.path,
      path: file.path,
      is_dir: file.is_dir,
    }));
    const groups = [
      ['Aplicaciones', apps],
      ['Aplicaciones de Ubuntu', systemApps],
      ['Archivos y carpetas', files.concat(places)],
      ['Configuración', settings],
    ].filter((group) => group[1].length);
    // El estado se reconstruye en cada render para mantenerse sincronizado con el DOM.
    const collected = [];
    if (!groups.length) {
      box.innerHTML = '<div class="mks-start-empty">Sin resultados para «' + escapeHtml(query) + '»</div>';
      box.hidden = false;
      state.results = collected;
      state.active = -1;
      return;
    }
    let html = '';
    groups.forEach((group) => {
      html += '<div class="mks-start-group">' + escapeHtml(group[0]) + '</div>';
      group[1].forEach((result) => {
        const index = collected.length;
        collected.push(result);
        html += '<button type="button" role="option" aria-selected="false" class="mks-start-item" data-index="' + index + '">' +
          '<img src="' + escapeHtml(result.iconUrl || (window.mksIcon ? window.mksIcon(result.icon, 'folder') : '/icons/aero-glass/folders/folder.svg')) + '" data-fallback="' + escapeHtml(result.iconFallback || result.icon) + '" alt="">' +
          '<span class="mks-start-label">' + escapeHtml(result.label) + '</span>' +
          '<span class="mks-start-hint">' + escapeHtml(result.hint) + '</span></button>';
      });
    });
    state.results = collected;
    box.innerHTML = html;
    fallbackIcons(box);
    box.hidden = false;
    state.active = -1;
    box.scrollTop = 0;
  }

  function moveActive(delta) {
    if (!state.results.length) return;
    const box = resultsBox();
    const items = $$('.mks-start-item', box);
    if (!items.length) return;
    state.active = (state.active + delta + items.length) % items.length;
    items.forEach((item, index) => {
      const selected = index === state.active;
      item.classList.toggle('active', selected);
      item.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected) item.scrollIntoView({ block: 'nearest' });
    });
  }

  async function run(query) {
    state.query = query;
    state.files = [];
    state.active = -1;
    if (!query.trim() || query.trim().length < 2) { hideResults(); render(); return; }
    render();
    const ticket = ++state.request;
    const files = await searchFiles(query.trim());
    if (ticket !== state.request) return;
    state.files = files;
    render();
  }

  function bind() {
    const input = $('#startSearch');
    if (!input || input.dataset.mksStartBound === '1') return;
    input.dataset.mksStartBound = '1';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', 'mksStartResults');
    input.setAttribute('autocomplete', 'off');

    // Filtro instantáneo de programas (comportamiento existente) preservado.
    const filterPrograms = (query) => {
      $$('.program-item').forEach((button) => {
        button.style.display = button.textContent.toLocaleLowerCase('es').includes(query) ? 'flex' : 'none';
      });
    };

    input.addEventListener('input', () => {
      const query = input.value.trim();
      filterPrograms(query.toLocaleLowerCase('es'));
      input.setAttribute('aria-expanded', query ? 'true' : 'false');
      // Los lugares y las aplicaciones se validan contra el disco en el primer uso, ya con sesion.
      if (query.length >= 2) { loadPlaces(); loadSystemApps(); }
      clearTimeout(state.timer);
      state.timer = setTimeout(() => run(input.value), 220);
    });

    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') { event.preventDefault(); moveActive(1); return; }
      if (event.key === 'ArrowUp') { event.preventDefault(); moveActive(-1); return; }
      if (event.key === 'Enter') {
        const active = state.active >= 0 ? state.results[state.active] : state.results[0];
        if (active) { event.preventDefault(); openResult(active); }
        return;
      }
      if (event.key === 'Escape') { hideResults(); }
    });

    document.addEventListener('click', (event) => {
      const item = event.target.closest('.mks-start-item');
      if (item) {
        const index = Number(item.dataset.index);
        const result = state.results[index];
        if (result) openResult(result);
        return;
      }
      const box = $('#mksStartResults');
      if (!box || box.hidden) return;
      // No ocultar por clics dentro del propio menu Inicio (boton de aplicaciones).
      if (!box.contains(event.target) && !event.target.closest('.start-search') && !event.target.closest('#startmenu')) hideResults();
    });

    document.addEventListener('pointerdown', (event) => {
      const box = $('#mksStartResults');
      if (!box || box.hidden) return;
      if (!box.contains(event.target) && !event.target.closest('.start-search')) hideResults();
    });
  }

  window.mksStartMenu = { search: run, hide: hideResults, bind, state, showSystemApps: showSystemApps };

  // Abrir la Terminal aunque no exista todavia: el listener vive a nivel global
  // para evitar depender de que una terminal ya este inicializada.
  window.addEventListener('mks:open-terminal', () => {
    if (typeof openApp === 'function') openApp('terminal');
  });

  async function showSystemApps() {
    const box = resultsBox();
    if (!box) return;
    await loadSystemApps();
    const collected = APPS_SYSTEM.map((app) => ({
      kind: 'system-app',
      app,
      label: app.name,
      icon: app.terminal ? 'terminal.svg' : 'settings.svg',
      iconUrl: appIconUrl(app, app.terminal ? 'terminal' : 'settings'),
      iconFallback: app.terminal ? 'terminal' : 'settings',
      hint: app.terminal ? 'Se abre en la Terminal' : 'Aplicación gráfica del servidor',
    }));
    if (!collected.length) {
      box.innerHTML = '<div class="mks-start-empty">No se detectaron aplicaciones .desktop en el servidor.</div>';
      box.hidden = false;
      state.results = [];
      return;
    }
    state.results = collected;
    state.query = '';
    state.active = -1;
    box.innerHTML = '<div class="mks-start-group">Aplicaciones de Ubuntu · Todos los programas</div>' +
      collected.map((result, index) => (
        '<button type="button" role="option" aria-selected="false" class="mks-start-item" data-index="' + index + '">' +
        '<img src="' + escapeHtml(result.iconUrl || (window.mksIcon ? window.mksIcon(result.icon, 'folder') : '/icons/aero-glass/folders/folder.svg')) + '" data-fallback="' + escapeHtml(result.iconFallback) + '" alt="">' +
        '<span class="mks-start-label">' + escapeHtml(result.label) + '</span>' +
        '<span class="mks-start-hint">' + escapeHtml(result.hint) + '</span></button>'
      )).join('');
    fallbackIcons(box);
    box.hidden = false;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();