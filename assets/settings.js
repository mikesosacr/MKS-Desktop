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
    { id: 'appearance', label: 'Apariencia y personalización', icon: 'settings' },
    { id: 'taskbar', label: 'Barra de tareas e Inicio', icon: 'taskbar' },
    { id: 'explorer', label: 'Explorador de archivos', icon: 'folderOpen' },
    { id: 'system', label: 'Sistema', icon: 'server' },
    { id: 'users', label: 'Usuarios y sesiones', icon: 'users' },
    { id: 'admin', label: 'Administración de usuarios', icon: 'admin' },
    { id: 'about', label: 'Acerca de MKS', icon: 'about' },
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

  let iconObserver = null;

  function currentIconPack() {
    try {
      return readAll().iconPack === 'compact' ? 'mks-compact' : 'mks-aero';
    } catch (error) {
      return 'mks-aero';
    }
  }

  function rewriteIcon(image) {
    if (!image || image.tagName !== 'IMG') return;
    const source = image.getAttribute('src') || '';
    const wanted = currentIconPack();
    if (source.includes('/icons/mks-aero/')) {
      image.setAttribute('src', source.replace('/icons/mks-aero/', '/icons/' + wanted + '/'));
    } else if (source.includes('/icons/mks-compact/')) {
      image.setAttribute('src', source.replace('/icons/mks-compact/', '/icons/' + wanted + '/'));
    }
  }

  function applyIconPack(pack) {
    const wanted = pack === 'compact' ? 'mks-compact' : 'mks-aero';
    document.querySelectorAll('img').forEach((image) => {
      const source = image.getAttribute('src') || '';
      if (source.includes('/icons/mks-aero/')) {
        image.setAttribute('src', source.replace('/icons/mks-aero/', '/icons/' + wanted + '/'));
      } else if (source.includes('/icons/mks-compact/')) {
        image.setAttribute('src', source.replace('/icons/mks-compact/', '/icons/' + wanted + '/'));
      }
    });
    // Los iconos que se anaden despues (Explorador, Papelera, Inicio, Panel)
    // tambien deben respetar el paquete elegido.
    if (!iconObserver && document.documentElement) {
      iconObserver = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
          mutation.addedNodes.forEach((node) => {
            if (!node || node.nodeType !== 1) return;
            rewriteIcon(node);
            if (node.querySelectorAll) node.querySelectorAll('img').forEach(rewriteIcon);
          });
        });
      });
      iconObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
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
    if (id === 'admin') loadAdminSection();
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

/* Fragmento añadido a settings.js: seccion de administracion de usuarios.
   Se inserta antes de la definicion de escapeHtml mediante el script de build. */

  async function apiRequest(url, options) {
    const response = await fetch(url, Object.assign({ cache: 'no-store', credentials: 'same-origin' }, options || {}));
    const data = await response.json().catch(() => ({ error: 'Respuesta inválida del servidor' }));
    if (!response.ok) throw new Error(data.error || ('HTTP ' + response.status));
    return data;
  }

  function notify(message, type) {
    if (window.mksAeroToast) window.mksAeroToast(message, type || 'success');
  }

  let adminUsers = [];

  async function loadAdminSection() {
    const box = $('#mksAdminUsers');
    if (box) box.innerHTML = '<div class="mks-set-loading">Consultando las cuentas del sistema…</div>';
    try {
      const data = await apiRequest('/api/admin/users');
      const protectedNames = ['ubuntu', 'root', 'opc', 'hestiaweb'];
      adminUsers = (Array.isArray(data.users) ? data.users : []).map((user) => ({
        name: user.name,
        uid: user.uid,
        home: user.home,
        shell: user.shell,
        admin: !!user.admin,
        protected: protectedNames.indexOf(user.name) >= 0,
      }));
      renderAdminUsers();
    } catch (error) {
      if (box) box.innerHTML = '<div class="mks-set-error">No se pudo consultar las cuentas: ' + escapeHtml(error.message) + '</div>';
    }
  }

  function renderAdminUsers() {
    const box = $('#mksAdminUsers');
    if (!box) return;
    if (!adminUsers.length) {
      box.innerHTML = '<div class="mks-set-loading">Consultando las cuentas del sistema…</div>';
      return;
    }
    box.innerHTML = '<div class="mks-admin-users">' + adminUsers.map((user) => (
      '<div class="mks-admin-user" data-name="' + escapeHtml(user.name) + '">' +
      '<div class="mks-admin-user-head"><strong>' + escapeHtml(user.name) + '</strong>' +
      (user.admin ? '<span class="mks-admin-badge">Administrador</span>' : '<span class="mks-admin-badge normal">Usuario</span>') +
      (user.protected ? '<span class="mks-admin-badge lock">Protegida</span>' : '') +
      '</div>' +
      '<small>UID ' + user.uid + ' · ' + escapeHtml(user.home) + ' · ' + escapeHtml(user.shell) + '</small>' +
      (user.protected ? '' :
        '<div class="mks-admin-user-actions">' +
        '<button type="button" class="mks-btn" data-admin-toggle="' + escapeHtml(user.name) + '" data-admin-current="' + (user.admin ? '1' : '0') + '">' +
        (user.admin ? 'Quitar administrador' : 'Hacer administrador') + '</button>' +
        '<button type="button" class="mks-btn danger" data-admin-delete="' + escapeHtml(user.name) + '">Eliminar cuenta</button>' +
        '</div>') +
      '</div>'
    )).join('') + '</div>';
  }

  async function createAdminUser() {
    const name = ($('#mksAdminName') || {}).value || '';
    const password = ($('#mksAdminPass') || {}).value || '';
    const confirm = ($('#mksAdminConfirm') || {}).value || '';
    const admin = ($('#mksAdminSudo') || {}).checked || false;
    if (!name.trim()) { notify('Escribí un nombre de usuario.', 'error'); return; }
    if (password.length < 12) { notify('La contraseña debe tener al menos 12 caracteres.', 'error'); return; }
    if (password !== confirm) { notify('Las contraseñas no coinciden.', 'error'); return; }
    const button = $('#mksAdminCreate');
    if (button) button.disabled = true;
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ name: name.trim(), password, admin }),
      });
      notify('Cuenta «' + name.trim() + '» creada' + (admin ? ' con permisos de administrador.' : '.'));
      $('#mksAdminName').value = '';
      $('#mksAdminPass').value = '';
      $('#mksAdminConfirm').value = '';
      $('#mksAdminSudo').checked = false;
      await loadAdminSection();
    } catch (error) {
      notify('No se pudo crear la cuenta: ' + error.message, 'error');
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function toggleAdmin(name, currentAdmin) {
    const target = adminUsers.filter((user) => user.name === name)[0];
    const promoted = currentAdmin !== '1';
    const accepted = window.mksAeroAsk
      ? await window.mksAeroAsk(
          'Administración de usuarios',
          promoted
            ? '¿Conceder permisos de administrador a «' + name + '»? Podrá usar sudo en el servidor.'
            : '¿Retirar los permisos de administrador de «' + name + '»?',
          promoted ? 'Conceder administrador' : 'Retirar administrador'
        )
      : false;
    if (!accepted) return;
    try {
      await apiRequest('/api/admin/users/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ name, admin: promoted }),
      });
      notify(promoted ? '«' + name + '» ahora es administrador.' : '«' + name + '» ya no es administrador.');
      if (target) target.admin = promoted;
      renderAdminUsers();
    } catch (error) {
      notify('No se pudo modificar la cuenta: ' + error.message, 'error');
    }
  }

  async function deleteAdminUser(name) {
    const accepted = window.mksAeroAsk
      ? await window.mksAeroAsk(
          'Eliminar cuenta',
          '¿Eliminar la cuenta «' + name + '» y su carpeta personal? Esta acción no se puede deshacer.',
          'Eliminar cuenta'
        )
      : false;
    if (!accepted) return;
    try {
      await apiRequest('/api/admin/users/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ name }),
      });
      notify('Cuenta «' + name + '» eliminada.');
      adminUsers = adminUsers.filter((user) => user.name !== name);
      renderAdminUsers();
    } catch (error) {
      notify('No se pudo eliminar la cuenta: ' + error.message, 'error');
    }
  }

  function bindAdminSection(root) {
    if (!root || root.dataset.mksAdminBound === '1') return;
    root.dataset.mksAdminBound = '1';
    root.addEventListener('click', (event) => {
      const create = event.target.closest('#mksAdminCreate');
      if (create) { createAdminUser(); return; }
      const toggle = event.target.closest('[data-admin-toggle]');
      if (toggle) { toggleAdmin(toggle.dataset.adminToggle, toggle.dataset.adminCurrent); return; }
      const remove = event.target.closest('[data-admin-delete]');
      if (remove) { deleteAdminUser(remove.dataset.adminDelete); return; }
    });
    root.addEventListener('keydown', (event) => {
      if (event.target && event.target.id === 'mksAdminConfirm' && event.key === 'Enter') {
        event.preventDefault();
        createAdminUser();
      }
    });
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
    get, set, applyAll, reset, populate, bind, applyIconPack,
    open: function (root) {
      if (!root) return;
      bind(root);
      bindAdminSection(root);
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
      '<img src="' + (window.mksIcon ? window.mksIcon(section.icon, 'settings') : '/icons/aero-glass/system/control-panel.svg') + '" alt="">' + escapeHtml(section.label) + '</button>'
    )).join('');
  }

  applyAll();
})();