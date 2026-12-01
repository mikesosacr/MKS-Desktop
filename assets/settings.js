/* MKS_SETTINGS_V2 — Panel de control por secciones.
 * Evoluciona MKS_SETTINGS_V1 conservando todas las preferencias y su
 * persistencia; añade navegación por secciones y una sección Sistema con
 * información real del servidor.
 */
(function () {
  'use strict';

  const KEY = 'mksSettingsV1';
  const SECTION_KEY = 'mksSettingsSection';
  const DEFAULTS = {
    wallpaper: 'aero1',
    theme: 'aero-light',
    iconPack: 'aero',
    effects: true,
    taskbarAutohide: false,
    clockSeconds: false,
    iconSize: 'normal',
    explorerView: 'details',
    explorerSort: 'name',
    explorerOrder: 'asc',
    explorerHidden: false,
  };

  const SECTIONS = [
    { id: 'appearance', label: 'Apariencia y personalización', icon: 'monitor.svg' },
    { id: 'taskbar', label: 'Barra de tareas e Inicio', icon: 'computer.svg' },
    { id: 'explorer', label: 'Explorador de archivos', icon: 'folder.svg' },
    { id: 'system', label: 'Sistema', icon: 'settings.svg' },
    { id: 'users', label: 'Usuarios y sesiones', icon: 'security.svg' },
    { id: 'about', label: 'Acerca de MKS', icon: 'security.svg' },
  ];

  function readAll() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || '{}');
      return Object.assign({}, DEFAULTS, parsed);
    } catch (error) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function get(name) {
    return readAll()[name];
  }

  function set(name, value) {
    const settings = readAll();
    settings[name] = value;
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch (error) {
      if (window.mksAeroToast) window.mksAeroToast('No se pudo guardar la preferencia en el navegador.', 'error');
      return false;
    }
    applyAll();
    return true;
  }

  function applyIconPack(pack) {
    const wanted = pack === 'compact' ? 'mks-compact' : 'mks-aero';
    document.querySelectorAll('img[src*="/icons/mks-aero/"]').forEach((image) => {
      image.src = image.src.replace('/icons/mks-aero/', '/icons/' + wanted + '/');
    });
    document.querySelectorAll('img[src*="/icons/mks-compact/"]').forEach((image) => {
      if (wanted !== 'mks-compact') image.src = image.src.replace('/icons/mks-compact/', '/icons/mks-aero/');
    });
  }

  function applyAll() {
    const settings = readAll();
    const root = document.documentElement;
    const body = document.body;
    root.dataset.mksWallpaper = settings.wallpaper;
    root.dataset.mksTheme = settings.theme;
    root.dataset.mksIconPack = settings.iconPack;
    applyIconPack(settings.iconPack);
    body.classList.toggle('mks-no-effects', settings.effects === false);
    body.classList.toggle('mks-taskbar-auto', settings.taskbarAutohide === true);
    root.dataset.mksIcons = settings.iconSize;
  }

  function activeSection() {
    try {
      const stored = localStorage.getItem(SECTION_KEY);
      if (stored && SECTIONS.some((section) => section.id === stored)) return stored;
    } catch (error) { /* almacenamiento no disponible */ }
    return 'appearance';
  }

  function showSection(id) {
    try { localStorage.setItem(SECTION_KEY, id); } catch (error) { /* ignorar */ }
    $$('[data-section]').forEach((element) => {
      element.classList.toggle('active', element.dataset.section === id);
    });
    $$('[data-section-nav]').forEach((button) => {
      const selected = button.dataset.sectionNav === id;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-selected', selected ? 'true' : 'false');
    });
    if (id === 'system') loadSystemInfo();
    if (id === 'users') loadUsers();
  }

  async function loadSystemInfo() {
    const box = $('#mksSetSystemInfo');
    if (!box) return;
    box.innerHTML = '<div class="mks-set-loading">Consultando el servidor…</div>';
    try {
      const response = await fetch('/api/system/info', { cache: 'no-store', credentials: 'same-origin' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || ('HTTP ' + response.status));
      const memory = data.memory || {};
      const rows = [
        ['Equipo', data.hostname || '—'],
        ['Sistema operativo', data.os || '—'],
        ['Kernel', data.kernel || '—'],
        ['Arquitectura', data.architecture || '—'],
        ['Procesador', data.cpu_model || '—'],
        ['Núcleos', data.cpu_cores + ' núcleos lógicos'],
        ['Memoria total', (memory.total_kb ? Math.round(memory.total_kb / 1024) + ' MB' : '—')],
        ['Tiempo activo', data.uptime_text || '—'],
        ['Carga del sistema', (data.load_average || []).map((value) => Number(value).toFixed(2)).join(' · ')],
      ];
      box.innerHTML = '<dl class="mks-set-system-grid">' +
        rows.map((row) => '<dt>' + escapeHtml(row[0]) + '</dt><dd>' + escapeHtml(row[1]) + '</dd>').join('') +
        '</dl><p class="mks-set-note">Datos reales leídos de /proc y de la distribución Ubuntu instalada en el VPS.</p>';
    } catch (error) {
      box.innerHTML = '<div class="mks-set-error">No se pudo consultar el sistema: ' + escapeHtml(error.message) + '</div>';
    }
  }

  async function loadUsers() {
    const box = $('#mksSetUsersInfo');
    if (!box) return;
    box.innerHTML = '<div class="mks-set-loading">Consultando las cuentas del sistema…</div>';
    try {
      const response = await fetch('/api/system/users', { cache: 'no-store', credentials: 'same-origin' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || ('HTTP ' + response.status));
      const users = (data.users || []).filter((user) => user.uid >= 1000 || user.uid === 0 || user.name === 'ubuntu');
      const serviceCount = (data.users || []).length - users.length;
      box.innerHTML =
        '<div class="mks-set-users">' +
        users.map((user) => (
          '<div class="mks-set-user' + (user.uid === 0 ? ' admin' : '') + '">' +
          '<div class="mks-set-user-head"><strong>' + escapeHtml(user.name) + '</strong>' +
          '<span class="mks-set-user-kind">' + escapeHtml(user.kind) + '</span></div>' +
          '<small>UID ' + user.uid + ' · GID ' + user.gid + ' · ' + escapeHtml(user.home) + ' · ' + escapeHtml(user.shell) + '</small>' +
          '</div>'
        )).join('') +
        '</div>' +
        '<p class="mks-set-note">' + users.length + ' cuentas visibles (' + serviceCount + ' cuentas de servicio ocultas por claridad). ' +
        'Son las cuentas reales de Ubuntu leídas de <code>/etc/passwd</code> en modo solo lectura. ' +
        'Las preferencias del escritorio MKS (fondo, iconos, accesos) se guardan en este navegador y <strong>no</strong> son cuentas del sistema.</p>';
    } catch (error) {
      box.innerHTML = '<div class="mks-set-error">No se pudo consultar los usuarios: ' + escapeHtml(error.message) + '</div>';
    }
  }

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

  function reset() {
    try { localStorage.removeItem(KEY); } catch (error) { /* ignorar */ }
    applyAll();
    const root = document.getElementById('win-settings');
    if (root) { populate(root); showSection(activeSection()); }
    if (window.mksAeroToast) window.mksAeroToast('Preferencias restablecidas.');
  }

  function populate(root) {
    if (!root) return;
    const settings = readAll();
    $$('[data-setting]', root).forEach((control) => {
      const name = control.dataset.setting;
      const value = settings[name];
      if (control.type === 'checkbox') control.checked = value === true;
      else control.value = String(value);
    });
    $$('.mks-set-wall[data-wall]', root).forEach((button) => {
      button.classList.toggle('active', button.dataset.wall === settings.wallpaper);
    });
  }

  function bind(root) {
    if (!root || root.dataset.mksSettingsBound === '1') return;
    root.dataset.mksSettingsBound = '1';
    root.addEventListener('change', (event) => {
      const control = event.target.closest('[data-setting]');
      if (!control) return;
      const name = control.dataset.setting;
      const value = control.type === 'checkbox' ? control.checked : control.value;
      set(name, value);
      toastSetting(name);
    });
    root.addEventListener('click', (event) => {
      const nav = event.target.closest('[data-section-nav]');
      if (nav) { showSection(nav.dataset.sectionNav); return; }
      const wall = event.target.closest('[data-wall]');
      if (wall) {
        set('wallpaper', wall.dataset.wall);
        populate(root);
        return;
      }
      if (event.target.closest('[data-settings-reset]')) {
        const accepted = window.mksAeroAsk
          ? window.mksAeroAsk('Panel de control', '¿Restablecer todas las preferencias del escritorio?', 'Restablecer')
          : false;
        if (accepted) reset();
      }
    });
  }

  function toastSetting(name) {
    const labels = {
      wallpaper: 'Fondo del escritorio',
      theme: 'Tema del escritorio',
      iconPack: 'Paquete de iconos',
      effects: 'Efectos visuales',
      taskbarAutohide: 'Barra de tareas',
      clockSeconds: 'Reloj',
      iconSize: 'Iconos del escritorio',
      explorerView: 'Vista del Explorador',
      explorerSort: 'Orden del Explorador',
      explorerOrder: 'Dirección del orden',
      explorerHidden: 'Archivos ocultos',
    };
    if (window.mksAeroToast) window.mksAeroToast(labels[name] + ': preferencia aplicada.');
  }

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  window.mksSettings = {
    get, set, applyAll, reset, populate, bind,
    open: function (root) {
      if (!root) return;
      bind(root);
      buildNavigation(root);
      populate(root);
      showSection(activeSection());
    },
    showSection,
  };

  function buildNavigation(root) {
    const nav = $('.mks-set-nav', root);
    if (!nav || nav.dataset.mksNavReady === '1') return;
    nav.dataset.mksNavReady = '1';
    nav.innerHTML = SECTIONS.map((section) => (
      '<button type="button" role="tab" data-section-nav="' + section.id + '" aria-selected="false">' +
      '<img src="/icons/mks-aero/' + section.icon + '" alt="">' + escapeHtml(section.label) + '</button>'
    )).join('');
  }

  applyAll();
})();