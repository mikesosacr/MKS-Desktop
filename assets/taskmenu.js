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
    $$('#mksTaskMenu,#mksClockPanel').forEach((element) => element.remove());
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKeyDown, true);
  }

  function onOutside(event) {
    const menu = $('#mksTaskMenu');
    const panel = $('#mksClockPanel');
    if (menu && !menu.contains(event.target) && !event.target.closest('.taskapp')) removeMenus();
    else if (panel && !panel.contains(event.target) && !event.target.closest('.clock')) removeMenus();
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

  function showDesktop() {
    $$('.window').forEach((element) => {
      if (element.classList.contains('hidden')) return;
      element.classList.add('hidden');
    });
    $$('.taskapp').forEach((button) => button.classList.remove('active'));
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
      icon.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        buildMenu(event.clientX, event.clientY, icon.getAttribute('aria-label') || 'Bandeja', [
          ['Abrir ' + (icon.getAttribute('aria-label') || 'panel'), () => icon.click()],
          null,
          ['Ocultar este indicador', async () => {
            const accepted = window.mksAeroAsk
              ? await window.mksAeroAsk('Bandeja del sistema', '¿Ocultar este indicador de la bandeja? Podés restaurarlo desde el Panel de control.', 'Ocultar')
              : false;
            if (!accepted) return;
            icon.style.display = 'none';
            try { localStorage.setItem('mksTrayHidden-' + icon.dataset.open, '1'); } catch (error) { /* ignorar */ }
          }, false],
        ]);
      });
    });
    // Restaurar indicadores ocultos previamente
    trayIcons.forEach((icon) => {
      try {
        if (localStorage.getItem('mksTrayHidden-' + icon.dataset.open) === '1') icon.style.display = 'none';
      } catch (error) { /* ignorar */ }
    });
  }

  window.mksTaskMenus = { bind, removeMenus };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})();