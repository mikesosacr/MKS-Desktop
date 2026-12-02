/* MKS_TASKBAR_MENUS_V1
 * Menús contextuales propios de la barra de tareas y panel de reloj/calendario.
 * Reutiliza los diálogos Aero del sistema (mksAeroAsk) y no usa menús nativos.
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
      '&': amp + 'amp;', '<': lt + 'lt;', '>': gt + 'gt;', '"': quote + 'quot;', "'": apostrophe + '#39;',
    };
    return String(value).replace(/[&<>"']/g, (character) => entities[character]);
  }

  function removeMenus() {
    $$('#mksTaskMenu,#mksClockPanel,#mksTrayPanel').forEach((element) => element.remove());
    $$('.mks-tray-icon').forEach((element) => element.setAttribute('aria-expanded', 'false'));
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKeyDown, true);
  }

  function onOutside(event) {
    const menu = $('#mksTaskMenu');
    const panel = $('#mksClockPanel');
    const tray = $('#mksTrayPanel');
    if (menu && !menu.contains(event.target) && !event.target.closest('.taskapp')) removeMenus();
    else if (panel && !panel.contains(event.target) && !event.target.closest('.clock')) removeMenus();
    else if (tray && !tray.contains(event.target) && !event.target.closest('.mks-tray-icon')) removeMenus();
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') removeMenus();
  }

  function attachDismiss() {
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKeyDown, true);
  }

  function buildMenu(x, y, title, items) {
    removeMenus();
    const menu = document.createElement('div');
    menu.id = 'mksTaskMenu';
    menu.className = 'mks-context-menu';
    menu.setAttribute('role', 'menu');
    const heading = document.createElement('div');
    heading.className = 'mks-menu-heading';
    heading.textContent = title;
    menu.appendChild(heading);
    items.forEach((item) => {
      if (item === null) {
        const separator = document.createElement('div');
        separator.className = 'mks-menu-sep';
        menu.appendChild(separator);
        return;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item[0];
      if (item[2]) {
        button.disabled = true;
      }
      button.addEventListener('click', () => {
        removeMenus();
        item[1]();
      });
      menu.appendChild(button);
    });
    document.body.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(x, innerWidth - rect.width - 6)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, innerHeight - rect.height - 46)) + 'px';
    attachDismiss();
    menu.querySelector('button:not(:disabled)')?.focus();
  }

  function windowFor(id) {
    return document.getElementById(id);
  }

  function taskbarMenu(event, button) {
    const id = button.dataset.win;
    const window = windowFor(id);
    if (!window) return;
    const title = window.dataset.title || 'Ventana';
    const minimized = window.classList.contains('hidden');
    const maximized = window.classList.contains('maximized');
    const items = [
      ['Restaurar', () => {
        window.classList.remove('hidden');
        if (typeof focus === 'function') focus(window);
      }, minimized],
      [maximized ? 'Restaurar tamaño' : 'Maximizar', () => {
        if (typeof toggleMax === 'function') toggleMax(window);
        window.classList.remove('hidden');
      }, false],
      ['Minimizar', () => {
        window.classList.add('hidden');
        $$('.taskapp').forEach((element) => {
          if (element.dataset.win === id) element.classList.remove('active');
        });
      }, minimized],
      null,
      ['Cerrar', async () => {
        if (window.querySelector('.terminal-shell') && typeof window.querySelector('.terminal-shell')._mksTerminalDispose === 'function') {
          try { window.querySelector('.terminal-shell')._mksTerminalDispose(); } catch (error) { /* ignorar */ }
        }
        const accepted = window.mksAeroAsk
          ? await window.mksAeroAsk('Cerrar ventana', '¿Cerrar «' + title + '»?', 'Cerrar')
          : true;
        if (!accepted) return;
        window.remove();
        delete (typeof windows !== 'undefined' ? windows : {})[id.replace('win-', '')];
        $$('.taskapp').forEach((element) => { if (element.dataset.win === id) element.remove(); });
      }, false],
    ];
    buildMenu(event.clientX, event.clientY, title, items);
  }

  function clockPanel(event) {
    removeMenus();
    const now = new Date();
    const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const startWeekday = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const previousDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    let cells = '';
    for (let index = 0; index < startWeekday; index += 1) {
      cells += '<span class="mks-cal-day muted">' + (previousDays - startWeekday + index + 1) + '</span>';
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const isToday = day === now.getDate();
      cells += '<span class="mks-cal-day' + (isToday ? ' today' : '') + '">' + day + '</span>';
    }
    const panel = document.createElement('div');
    panel.id = 'mksClockPanel';
    panel.className = 'mks-clock-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Reloj y calendario');
    panel.innerHTML =
      '<div class="mks-clock-time">' + now.toLocaleTimeString('es-CR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '</div>' +
      '<div class="mks-clock-date">' + now.toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '</div>' +
      '<div class="mks-cal-head"><span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span></div>' +
      '<div class="mks-cal-grid">' + cells + '</div>' +
      '<div class="mks-clock-foot">' + monthNames[now.getMonth()] + ' ' + now.getFullYear() + '</div>';
    document.body.appendChild(panel);
    const rect = panel.getBoundingClientRect();
    panel.style.left = Math.max(4, Math.min(event.clientX, innerWidth - rect.width - 6)) + 'px';
    panel.style.top = Math.max(4, Math.min(event.clientY - rect.height - 10, innerHeight - rect.height - 48)) + 'px';
    attachDismiss();
  }

  let hiddenByShell = [];
  function showDesktop() {
    const open = $$('.window').filter((element) => !element.classList.contains('hidden'));
    if (open.length) {
      hiddenByShell = open;
      open.forEach((element) => element.classList.add('hidden'));
      $$('.taskapp').forEach((button) => button.classList.remove('active'));
      return;
    }
    if (hiddenByShell.length) {
      const restore = hiddenByShell;
      hiddenByShell = [];
      restore.forEach((element) => {
        element.classList.remove('hidden');
        if (window.mksShell && typeof window.mksShell.focusWindow === 'function') window.mksShell.focusWindow(element);
      });
    }
  }

  function taskbarAreaMenu(event) {
    const autohide = window.mksSettings && window.mksSettings.get('taskbarAutohide') === true;
    buildMenu(event.clientX, event.clientY, 'Barra de tareas', [
      ['Mostrar escritorio', showDesktop, false],
      null,
      ['Abrir el Panel de control', () => {
        if (typeof openApp === 'function') openApp('settings');
      }, false],
      [autohide ? 'Mostrar siempre la barra' : 'Ocultar la barra automáticamente', () => {
        if (window.mksSettings) window.mksSettings.set('taskbarAutohide', !autohide);
      }, false],
    ]);
  }

  /* ------------------- Panel rapido de la bandeja ------------------- */

  function formatBytes(value) {
    const bytes = Number(value) || 0;
    if (bytes < 1024) return bytes + ' B';
    const units = ['KB', 'MB', 'GB', 'TB'];
    let size = bytes / 1024;
    let unit = 0;
    while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit += 1; }
    return size.toFixed(size >= 10 ? 0 : 1) + ' ' + units[unit];
  }

  function positionTrayPanel(panel, anchor) {
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    let left = 6;
    let top = Math.max(6, innerHeight - rect.height - 8);
    if (anchor) {
      const anchorRect = anchor.getBoundingClientRect();
      left = Math.max(6, Math.min(anchorRect.left + anchorRect.width / 2 - rect.width / 2, innerWidth - rect.width - 8));
      top = anchorRect.top - rect.height - 8;
      if (top < 6) top = Math.min(innerHeight - rect.height - 8, anchorRect.bottom + 8);
    }
    panel.style.left = Math.round(left) + 'px';
    panel.style.top = Math.round(Math.max(6, Math.min(top, innerHeight - rect.height - 8))) + 'px';
  }

  function trayPanelShell(kind, title, icon, anchor) {
    removeMenus();
    const panel = document.createElement('div');
    panel.id = 'mksTrayPanel';
    panel.className = 'mks-tray-panel';
    panel.dataset.kind = kind;
    if (anchor && anchor.id) panel.dataset.anchorId = anchor.id;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', title);
    panel.innerHTML =
      '<div class="mks-tray-panel-head">' +
      '<img src="/icons/aero-glass/' + (kind === 'audio' ? 'media/volume.svg' : 'devices/router.svg') + '" alt="">' +
      '<strong>' + escapeHtml(title) + '</strong>' +
      '<button type="button" aria-label="Cerrar">✕</button></div>' +
      '<div class="mks-tray-panel-body"><div class="mks-tray-panel-row"><span>Consultando…</span><b></b></div></div>' +
      '<div class="mks-tray-panel-actions">' +
      '<button type="button" data-tray-action="refresh">Actualizar</button>' +
      '<button type="button" class="primary" data-tray-action="open">Abrir ventana</button></div>';
    document.body.appendChild(panel);
    positionTrayPanel(panel, anchor);
    panel.querySelector('.mks-tray-panel-head button').addEventListener('click', removeMenus);
    panel.querySelector('[data-tray-action="refresh"]').addEventListener('click', () => loadTrayPanel(kind, panel));
    panel.querySelector('[data-tray-action="open"]').addEventListener('click', () => {
      removeMenus();
      if (typeof openApp === 'function') openApp(kind);
    });
    attachDismiss();
    return panel;
  }

  async function loadTrayPanel(kind, panel) {
    const body = panel.querySelector('.mks-tray-panel-body');
    if (!body) return;
    const anchor = panel.dataset.anchorId ? document.getElementById(panel.dataset.anchorId) : null;
    body.innerHTML = '<div class="mks-tray-panel-state"><i></i><div><strong>Consultando…</strong><small>Leyendo el estado real del servidor.</small></div></div>';
    try {
      if (kind === 'audio') {
        const response = await fetch('/api/system/audio', { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const data = await response.json();
        const mixer = data.mixer || {};
        if (data.available) {
          body.innerHTML =
            '<div class="mks-tray-panel-state"><i></i><div><strong>Audio disponible</strong><small>' +
            escapeHtml((data.server && data.server.name) || 'Servidor de audio activo') + '</small></div></div>' +
            '<div class="mks-tray-panel-row"><span>Volumen maestro</span><b>' +
            escapeHtml(mixer.master_percent === undefined || mixer.master_percent === null ? '—' : mixer.master_percent + '%') + '</b></div>' +
            '<div class="mks-tray-panel-row"><span>Estado</span><b>' + (mixer.muted ? 'Silenciado' : 'Activo') + '</b></div>' +
            ((data.sinks || []).map((sink) => '<div class="mks-tray-panel-row"><span>Salida</span><b>' + escapeHtml(sink.name) + '</b></div>').join('') || '');
        } else {
          body.innerHTML =
            '<div class="mks-tray-panel-state warn"><i></i><div><strong>Sin dispositivo de audio</strong><small>' +
            escapeHtml(data.detail || 'Este servidor no expone salida de audio.') + '</small></div></div>';
        }
        setTrayBadge('#mksTrayAudioBadge', data.available ? '' : '!', data.available ? '' : 'warn');
      } else {
        const response = await fetch('/api/system/network', { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const data = await response.json();
        const interfaces = (data.interfaces || []).filter((item) => item.up);
        const addresses = (data.addresses || []).filter((entry) => entry.address !== '127.0.0.1');
        const online = interfaces.length > 0;
        body.innerHTML =
          '<div class="mks-tray-panel-state' + (online ? '' : ' bad') + '"><i></i><div><strong>' +
          (online ? 'Conectado' : 'Sin interfaces activas') + '</strong><small>' +
          escapeHtml(data.hostname || 'server') + ' · ' + interfaces.length + ' interface(s) activa(s)</small></div></div>' +
          '<div class="mks-tray-panel-row"><span>Puerta de enlace</span><b>' +
          escapeHtml(data.default_gateway || 'No configurada') + '</b></div>' +
          interfaces.map((item) => {
            const address = addresses.filter((entry) => entry.interface === item.name).map((entry) => entry.address + '/' + entry.prefix).join(', ');
            return '<div class="mks-tray-panel-row"><span>' + escapeHtml(item.name) + '</span><b>' +
              escapeHtml(address || 'Sin IPv4') + '</b></div>' +
              '<div class="mks-tray-panel-row"><span>Tráfico</span><b>↓ ' + formatBytes(item.rx_bytes) + ' · ↑ ' + formatBytes(item.tx_bytes) + '</b></div>';
          }).join('');
        setTrayBadge('#mksTrayNetworkBadge', online ? '' : '!', online ? '' : 'bad');
      }
    } catch (error) {
      body.innerHTML = '<div class="mks-tray-panel-state bad"><i></i><div><strong>No se pudo consultar</strong><small>' +
        escapeHtml(error.message) + '</small></div></div>';
    }
    positionTrayPanel(panel, anchor);
  }

  function setTrayBadge(selector, text, kind) {
    const badge = $(selector);
    if (!badge) return;
    if (!text) { badge.hidden = true; badge.textContent = ''; return; }
    badge.hidden = false;
    badge.textContent = text;
    badge.className = 'mks-tray-badge' + (kind ? ' ' + kind : '');
  }

  function openTrayPanel(kind, anchor) {
    const title = kind === 'audio' ? 'Volumen del sistema' : 'Conexiones de red';
    const icon = kind === 'audio' ? 'volume.svg' : 'network.svg';
    const panel = trayPanelShell(kind, title, icon, anchor);
    $$('.mks-tray-icon').forEach((element) => element.setAttribute('aria-expanded', 'false'));
    if (anchor) anchor.setAttribute('aria-expanded', 'true');
    loadTrayPanel(kind, panel);
  }

  async function refreshTrayBadges() {
    // Solo se consulta cuando hay sesion: antes del acceso la API responderia 401.
    const lock = document.getElementById('mkLock');
    if (lock && !lock.hidden) return;
    try {
      const response = await fetch('/api/system/network', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      const online = (data.interfaces || []).some((item) => item.up);
      setTrayBadge('#mksTrayNetworkBadge', online ? '' : '!', online ? '' : 'bad');
    } catch (error) { /* sin datos: sin insignia */ }
  }

  function bind() {
    const taskbar = $('.taskbar');
    if (!taskbar) return;
    taskbar.addEventListener('contextmenu', (event) => {
      const button = event.target.closest('.taskapp');
      if (!button) {
        if (event.target.closest('.clock') || event.target.closest('.mks-tray-icon') || event.target.closest('.start')) return;
        event.preventDefault();
        taskbarAreaMenu(event);
        return;
      }
      event.preventDefault();
      taskbarMenu(event, button);
    });
    taskbar.addEventListener('dblclick', (event) => {
      if (event.target.closest('.taskapp') || event.target.closest('.clock') || event.target.closest('.mks-tray-icon') || event.target.closest('.start')) return;
      showDesktop();
    });
    const clock = $('.clock');
    if (clock) {
      clock.addEventListener('click', (event) => {
        event.preventDefault();
        if ($('#mksClockPanel')) { removeMenus(); return; }
        clockPanel({ clientX: event.clientX, clientY: event.clientY });
      });
      clock.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        clockPanel(event);
      });
      clock.addEventListener('dblclick', (event) => {
        event.preventDefault();
        clockPanel({ clientX: event.clientX, clientY: event.clientY });
      });
    }
    const trayIcons = $$('.mks-tray-icon');
    trayIcons.forEach((icon) => {
      icon.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const kind = icon.dataset.tray || 'network';
        if ($('#mksTrayPanel') && $('#mksTrayPanel').dataset.kind === kind) { removeMenus(); return; }
        openTrayPanel(kind, icon);
      });
      icon.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        const kind = icon.dataset.tray || 'network';
        buildMenu(event.clientX, event.clientY, icon.getAttribute('aria-label') || 'Bandeja', [
          ['Abrir ' + (icon.getAttribute('aria-label') || 'panel'), () => openTrayPanel(kind, icon)],
          null,
          ['Abrir la ventana completa', () => {
            if (typeof openApp === 'function') openApp(kind);
          }, false],
          null,
          ['Ocultar este indicador', async () => {
            const accepted = window.mksAeroAsk
              ? await window.mksAeroAsk('Bandeja del sistema', '¿Ocultar este indicador de la bandeja? Podés restaurarlo desde el Panel de control.', 'Ocultar')
              : false;
            if (!accepted) return;
            icon.style.display = 'none';
            try { localStorage.setItem('mksTrayHidden-' + (icon.dataset.tray || icon.dataset.open), '1'); } catch (error) { /* ignorar */ }
          }, false],
        ]);
      });
    });
    const desktopButton = $('#mksTrayDesktop');
    if (desktopButton) {
      desktopButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        showDesktop();
      });
    }
    refreshTrayBadges();
    // Las insignias se refrescan periodicamente una vez iniciada la sesion.
    window.setInterval(() => refreshTrayBadges(), 60000);
    // Restaurar indicadores ocultos previamente
    trayIcons.forEach((icon) => {
      try {
        const key = 'mksTrayHidden-' + (icon.dataset.tray || icon.dataset.open);
        if (localStorage.getItem(key) === '1') icon.style.display = 'none';
      } catch (error) { /* ignorar */ }
    });
  }

  window.mksTaskMenus = { bind, removeMenus, showDesktop };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})();