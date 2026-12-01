/* MKS_SETTINGS_V1 — Panel de control real del escritorio.
 * Preferencias persistentes aplicadas en vivo: fondo, efectos, barra de
 * tareas, reloj, iconos y preferencias del Explorador.
 */
(function () {
  'use strict';

  const KEY = 'mksSettingsV1';
  const DEFAULTS = {
    wallpaper: 'aero1',
    effects: true,
    taskbarAutohide: false,
    clockSeconds: false,
    iconSize: 'normal',
    explorerView: 'details',
    explorerSort: 'name',
    explorerOrder: 'asc',
    explorerHidden: false,
  };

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

  function applyAll() {
    const settings = readAll();
    const root = document.documentElement;
    const body = document.body;
    root.dataset.mksWallpaper = settings.wallpaper;
    body.classList.toggle('mks-no-effects', settings.effects === false);
    body.classList.toggle('mks-taskbar-auto', settings.taskbarAutohide === true);
    root.dataset.mksIcons = settings.iconSize;
    // El reloj se recalcula solo; tick() lee esta preferencia en cada pasada.
  }

  function reset() {
    try {
      localStorage.removeItem(KEY);
    } catch (error) {
      /* almacenamiento no disponible */
    }
    applyAll();
    const root = document.getElementById('win-settings');
    if (root) populate(root);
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

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  function bind(root) {
    if (!root || root.dataset.mksSettingsBound === '1') return;
    root.dataset.mksSettingsBound = '1';
    root.addEventListener('change', (event) => {
      const control = event.target.closest('[data-setting]');
      if (!control) return;
      const name = control.dataset.setting;
      const value = control.type === 'checkbox' ? control.checked : control.value;
      set(name, value);
      toastSetting(name, value);
    });
    root.addEventListener('click', (event) => {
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

  function toastSetting(name, value) {
    const labels = {
      wallpaper: 'Fondo del escritorio',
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

  window.mksSettings = {
    get, set, applyAll, reset, populate, bind, readAll,
    open: function (root) {
      if (!root) return;
      bind(root);
      populate(root);
    },
  };
  applyAll();
})();
