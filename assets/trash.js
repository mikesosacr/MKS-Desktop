/* MKS_TRASH_REAL_V1 — Papelera real del sistema de archivos */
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

  function formatDate(seconds) {
    if (!seconds) return '—';
    return new Date(seconds * 1000).toLocaleString('es-CR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  }

  async function api(url, options) {
    const response = await fetch(url, Object.assign({ cache: 'no-store', credentials: 'same-origin' }, options || {}));
    const data = await response.json().catch(() => ({ error: 'Respuesta inválida del servidor' }));
    if (!response.ok) throw new Error(data.error || ('HTTP ' + response.status));
    return data;
  }

  function toast(message, type) {
    if (window.mksAeroToast) window.mksAeroToast(message, type || 'success');
  }

  function trashWindow() {
    return document.getElementById('win-trash');
  }

  async function load(root) {
    if (!root) return;
    const list = $('#mksTrashItems', root);
    const status = $('#mksTrashStatus', root);
    if (!list) return;
    list.innerHTML = '<div class="mks-trash-empty">Cargando Papelera…</div>';
    try {
      const data = await api('/api/fs/trash');
      const items = Array.isArray(data.items) ? data.items : [];
      if (!items.length) {
        list.innerHTML = '<div class="mks-trash-empty"><img src="/icons/mks-aero/trash-empty.svg" width="72" height="72" alt="">' +
          '<strong>La Papelera está vacía</strong><span>Los elementos que elimines aparecerán aquí y podrás restaurarlos.</span></div>';
      } else {
        list.innerHTML = items.map((item) => (
          '<div class="mks-trash-item" data-trash-id="' + escapeHtml(item.id) + '">' +
          '<img src="' + (item.is_dir ? '/icons/mks-aero/folder.svg' : '/icons/mks-aero/file.svg') + '" width="34" height="34" alt="">' +
          '<div class="mks-trash-info"><strong>' + escapeHtml(item.name || 'Elemento') + '</strong>' +
          '<small>' + escapeHtml(item.original_path || 'Ubicación desconocida') + '</small>' +
          '<small>Eliminado: ' + escapeHtml(formatDate(item.deleted_at)) + '</small></div>' +
          '<button type="button" class="mks-btn" data-mks-trash-restore="' + escapeHtml(item.id) + '">Restaurar</button>' +
          '<button type="button" class="mks-btn danger" data-mks-trash-delete="' + escapeHtml(item.id) + '">Eliminar definitivamente</button></div>'
        )).join('');
      }
      if (status) status.textContent = items.length + (items.length === 1 ? ' elemento' : ' elementos') + ' · Papelera real del servidor';
      if (window.mksExplorer && typeof window.mksExplorer.refreshIfTrash === 'function') window.mksExplorer.refreshIfTrash();
      if (typeof refreshTrashDesktopIcon === 'function') refreshTrashDesktopIcon(items);
    } catch (error) {
      list.innerHTML = '<div class="mks-trash-empty mks-error">No se pudo consultar la Papelera: ' + escapeHtml(error.message) + '</div>';
      if (status) status.textContent = 'Error de conexión con el servidor';
    }
  }

  function bind(root) {
    if (root.dataset.mksTrashBound === '1') return;
    root.dataset.mksTrashBound = '1';
    root.addEventListener('click', async (event) => {
      const refresh = event.target.closest('[data-trash-refresh]');
      if (refresh) { await load(root); return; }
      const restore = event.target.closest('[data-mks-trash-restore]');
      const remove = event.target.closest('[data-mks-trash-delete]');
      const button = restore || remove;
      if (!button) return;
      const id = button.dataset.mksTrashRestore || button.dataset.mksTrashDelete;
      if (!id) return;
      const row = button.closest('.mks-trash-item');
      const name = row ? (row.querySelector('strong')?.textContent || 'el elemento') : 'el elemento';
      if (restore) {
        const accepted = window.mksAeroAsk
          ? await window.mksAeroAsk('Restaurar elemento', '¿Restaurar «' + name + '» en su ubicación original?', 'Restaurar')
          : false;
        if (!accepted) return;
      } else {
        const accepted = window.mksAeroAsk
          ? await window.mksAeroAsk('Eliminar definitivamente', '¿Eliminar «' + name + '» de forma permanente? Esta acción no se puede deshacer.', 'Eliminar definitivamente')
          : false;
        if (!accepted) return;
      }
      button.disabled = true;
      try {
        await api(restore ? '/api/fs/trash/restore' : '/api/fs/trash/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ id }),
        });
        toast(restore ? 'Elemento restaurado.' : 'Elemento eliminado definitivamente.');
        await load(root);
        if (window.mksExplorer && typeof window.mksExplorer.refresh === 'function') window.mksExplorer.refresh();
      } catch (error) {
        toast('No se pudo completar la operación: ' + error.message, 'error');
        button.disabled = false;
      }
    });
  }

  window.mksTrash = {
    async open(root) {
      if (!root) return;
      bind(root);
      await load(root);
    },
    refresh: () => load(trashWindow()),
  };

  window.addEventListener('mks:open-trash', () => {
    if (typeof openApp === 'function') openApp('trash');
  });
})();
