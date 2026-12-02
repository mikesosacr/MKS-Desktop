/* MKS_SHELL_JS_V1 — Comportamiento del shell segun la referencia Aero Glass.
 *
 * Solo aporta lo que MKS no tenia: marcar la ventana activa (para el cristal
 * de la referencia), el boton de mostrar escritorio y la seleccion de los
 * iconos del escritorio. El arrastre, el doble clic para maximizar y el
 * redimensionado siguen en el gestor de ventanas de MKS.
 */
(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  function visibleWindows() {
    return $$('.window').filter((element) => !element.classList.contains('hidden'));
  }

  function focusWindow(element) {
    if (!element) return;
    $$('.window').forEach((other) => other.classList.toggle('active-window', other === element));
    $$('.taskapp').forEach((button) => button.classList.toggle('active', button.dataset.win === element.id));
  }

  /* Mostrar escritorio: lo controla taskmenu.js (un solo manejador). */
  function showDesktop() {
    if (window.mksTaskMenus && typeof window.mksTaskMenus.showDesktop === 'function') {
      window.mksTaskMenus.showDesktop();
      return;
    }
    visibleWindows().forEach((element) => element.classList.add('hidden'));
  }

  function bindShell() {
    if (document.documentElement.dataset.mksShellBound === '1') return;
    document.documentElement.dataset.mksShellBound = '1';

    // La ventana enfocada queda marcada (cristal de la referencia).
    document.addEventListener('pointerdown', (event) => {
      const element = event.target.closest('.window');
      if (element) focusWindow(element);
    }, true);

    // Seleccion de los iconos del escritorio
    const shortcuts = $('#desktop .shortcuts');
    if (shortcuts) {
      shortcuts.addEventListener('click', (event) => {
        const item = event.target.closest('.shortcut');
        $$('#desktop .shortcut').forEach((element) => element.classList.toggle('selected', element === item));
      });
    }
  }

  window.mksShell = { bind: bindShell, focusWindow, showDesktop, windows: visibleWindows };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindShell);
  else bindShell();
})();
