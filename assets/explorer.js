/* MKS_EXPLORER_REAL_V1
 * Explorador del sistema de archivos real. Sustituye al sandbox mks-files:
 * navega por el disco del servidor, edita archivos y usa la papelera real.
 */
(function () {
  'use strict';

  const state = {
    path: '/home/ubuntu',
    history: ['/home/ubuntu'],
    index: 0,
    entries: [],
    selection: new Set(),
    anchor: null,
    view: 'details',
    sort: 'name',
    order: 'asc',
    clipboard: null,
    query: '',
    request: 0,
    loading: false,
  };

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  function escapeHtml(value) {
    const amp = String.fromCharCode(38);
    const lt = String.fromCharCode(60);
    const gt = String.fromCharCode(62);
    const quote = String.fromCharCode(34);
    const apostrophe = String.fromCharCode(39);
    const entities = {
      '&': amp + 'amp;',
      '<': lt + 'lt;',
      '>': gt + 'gt;',
      '"': quote + 'quot;',
      "'": apostrophe + '#39;',
    };
    return String(value).replace(/[&<>"']/g, (character) => entities[character]);
  }

  function formatBytes(value) {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes < 0) return '—';
    if (bytes < 1024) return bytes + ' B';
    const units = ['KB', 'MB', 'GB', 'TB'];
    let size = bytes;
    let unit = -1;
    do { size /= 1024; unit += 1; } while (size >= 1024 && unit < units.length - 1);
    return (size >= 100 ? size.toFixed(0) : size >= 10 ? size.toFixed(1) : size.toFixed(2)) + ' ' + units[unit];
  }

  function formatDate(seconds) {
    if (!seconds) return '—';
    return new Date(seconds * 1000).toLocaleString('es-CR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  }

  function fileType(entry) {
    if (entry.is_dir) return 'Carpeta';
    const extension = (entry.ext || '').toLowerCase();
    const map = {
      txt: 'Documento de texto', md: 'Documento Markdown', log: 'Registro', json: 'Datos JSON',
      csv: 'Tabla CSV', pdf: 'Documento PDF', png: 'Imagen PNG', jpg: 'Imagen JPEG',
      jpeg: 'Imagen JPEG', gif: 'Imagen GIF', webp: 'Imagen WebP', svg: 'Gráfico SVG',
      mp3: 'Audio MP3', wav: 'Audio WAV', ogg: 'Audio OGG', mp4: 'Vídeo MP4', mkv: 'Vídeo MKV',
      zip: 'Comprimido ZIP', tar: 'Archivo TAR', gz: 'Comprimido GZ', '7z': 'Comprimido 7Z',
      deb: 'Paquete Debian', rpm: 'Paquete RPM', sh: 'Script de shell', py: 'Script Python',
      rs: 'Código Rust', js: 'JavaScript', css: 'Hoja de estilos', html: 'Documento HTML',
      conf: 'Configuración', service: 'Unidad systemd', socket: 'Socket', bin: 'Ejecutable',
    };
    return map[extension] || (extension ? 'Archivo ' + extension.toUpperCase() : 'Archivo');
  }

  function iconFor(entry) {
    if (entry.is_dir) return window.mksIcon ? window.mksIcon('folder') : '/icons/aero-glass/folders/folder.svg';
    const name = String(entry.name || '');
    const extension = (entry.ext || name.split('.').pop() || '').toLowerCase();
    if (window.mksFileIcon) return window.mksFileIcon(name, false);
    const legacy = {
      png: 'file-image', jpg: 'file-image', jpeg: 'file-image', gif: 'file-image',
      webp: 'file-image', svg: 'file-image', bmp: 'file-image',
      mp3: 'file-audio', wav: 'file-audio', ogg: 'file-audio', flac: 'file-audio', m4a: 'file-audio',
      mp4: 'file-video', mkv: 'file-video', webm: 'file-video', avi: 'file-video', mov: 'file-video',
      zip: 'file-archive', tar: 'file-archive', gz: 'file-archive', '7z': 'file-archive',
      rar: 'file-archive', xz: 'file-archive', bz2: 'file-archive',
      txt: 'file-text', md: 'file-markdown', log: 'file-log', csv: 'file-csv', pdf: 'file-pdf',
      doc: 'file-doc', docx: 'file-doc', odt: 'file-doc', rtf: 'file-rtf',
      html: 'file-html', htm: 'file-html', css: 'file-css', js: 'file-js', ts: 'file-ts',
      json: 'file-json', xml: 'file-xml', yaml: 'file-yaml', yml: 'file-yaml',
      py: 'file-python', sh: 'file-shell', bash: 'file-shell', sql: 'file-sql',
      php: 'file-php', c: 'file-code', h: 'file-code', cpp: 'file-code',
      iso: 'file-iso', exe: 'file-exe', dll: 'file-dll', apk: 'file-apk',
      ttf: 'file-font', otf: 'file-font', woff: 'file-font',
      pem: 'file-certificate', crt: 'file-certificate', key: 'file-key',
      epub: 'file-ebook', mobi: 'file-ebook', xls: 'file-sheet', xlsx: 'file-sheet',
      ods: 'file-sheet', ppt: 'file-slides', pptx: 'file-slides', odp: 'file-slides',
      m3u: 'file-playlist', m3u8: 'file-playlist', srt: 'file-subtitle', vtt: 'file-subtitle',
    };
    const key = legacy[extension];
    return key ? '/icons/aero-glass/files/' + key + '.svg' : '/icons/aero-glass/files/file.svg';
  }

  async function api(url, options) {
    const response = await fetch(url, Object.assign({ cache: 'no-store', credentials: 'same-origin' }, options || {}));
    const type = response.headers.get('Content-Type') || '';
    if (!type.includes('application/json')) {
      if (!response.ok) throw new Error('El servidor respondió HTTP ' + response.status);
      return response;
    }
    const data = await response.json().catch(() => ({ error: 'Respuesta inválida del servidor' }));
    if (!response.ok) {
      const error = new Error(data.error || ('HTTP ' + response.status));
      error.status = response.status;
      throw error;
    }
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

  function windowElement() {
    return document.getElementById('win-files');
  }

  function homePath() {
    return '/home/ubuntu';
  }

  function homeDirectory(name) {
    const candidates = [
      homePath() + '/Desktop',
      homePath() + '/Escritorio',
      homePath() + '/' + name,
    ];
    for (const candidate of candidates) {
      if (state.dirs && state.dirs[candidate]) return candidate;
    }
    return homePath() + '/' + name;
  }

  function setStatus(text, isError) {
    const status = $('#mksFsStatus', windowElement());
    if (!status) return;
    status.textContent = text;
    status.classList.toggle('mks-error', !!isError);
  }

  function updateChrome() {
    const root = windowElement();
    if (!root) return;
    const pathLabel = $('#mksFsPath', root);
    if (pathLabel) pathLabel.textContent = state.path;
    const back = $('[data-fs="back"]', root);
    const forward = $('[data-fs="forward"]', root);
    const up = $('[data-fs="up"]', root);
    if (back) back.disabled = state.index <= 0;
    if (forward) forward.disabled = state.index >= state.history.length - 1;
    if (up) up.disabled = state.path === '/';
    const search = $('#mksFsSearch', root);
    if (search) search.placeholder = 'Buscar en ' + (state.path === '/' ? 'el disco' : state.path);
    $$('[data-fs="action"]', root).forEach((button) => {
      button.disabled = state.loading;
    });
    renderBreadcrumbs();
    renderSidebar();
  }

  function renderBreadcrumbs() {
    const root = windowElement();
    const container = $('#mksFsCrumbs', root);
    if (!container) return;
    const parts = state.path === '/' ? [] : state.path.split('/').filter(Boolean);
    const crumbs = [{ label: 'Disco local', path: '/' }];
    let accumulated = '';
    parts.forEach((part) => {
      accumulated += '/' + part;
      crumbs.push({ label: part, path: accumulated });
    });
    container.innerHTML = crumbs.map((crumb, index) => (
      (index ? '<span class="mks-crumb-sep">›</span>' : '') +
      '<button type="button" class="mks-crumb" data-crumb="' + escapeHtml(crumb.path) + '">' +
      escapeHtml(crumb.label) + '</button>'
    )).join('');
  }

  function renderSidebar() {
    const root = windowElement();
    const container = $('#mksFsSidebar', root);
    if (!container) return;
    const candidates = [
      { label: 'Escritorio', path: homePath() + '/Desktop', icon: 'computer.svg' },
      { label: 'Escritorio', path: homePath() + '/Escritorio', icon: 'computer.svg' },
      { label: 'Documentos', path: homePath() + '/Documentos', icon: 'documents.svg' },
      { label: 'Descargas', path: homePath() + '/Descargas', icon: 'downloads.svg' },
      { label: 'Imágenes', path: homePath() + '/Imágenes', icon: 'images.svg' },
      { label: 'Música', path: homePath() + '/Música', icon: 'music.svg' },
      { label: 'Vídeos', path: homePath() + '/Vídeos', icon: 'videos.svg' },
      { label: 'Proyectos', path: homePath() + '/mks-desktop', icon: 'settings.svg' },
    ];
    const seen = new Set();
    const places = candidates.filter((place) => {
      if (seen.has(place.path)) return false;
      const exists = state.dirs && state.dirs[place.path];
      if (!exists) return false;
      seen.add(place.path);
      return true;
    });
    places.push({ label: 'Carpeta personal', path: homePath(), icon: 'folder.svg' });
    places.push({ label: 'Disco local', path: '/', icon: 'disk.svg' });
    const disks = (state.disks || []).filter((disk) => disk.mount !== '/');
    const diskItems = disks.map((disk) => ({
      label: disk.label || disk.mount,
      path: disk.mount,
      icon: 'disk.svg',
      locked: disk.readable === false,
      reason: disk.reason || 'El servicio no tiene permiso de lectura sobre este punto de montaje.',
    }));
    container.innerHTML =
      '<div class="mks-side-title">Lugares</div>' +
      places.map((place) => (
        '<button type="button" class="mks-place' + (state.path === place.path ? ' active' : '') + '" data-place="' + escapeHtml(place.path) + '">' +
        '<img src="/icons/mks-aero/' + place.icon + '" alt="">' + escapeHtml(place.label) + '</button>'
      )).join('') +
      '<button type="button" class="mks-place mks-place-trash" data-trash-open><img src="/icons/aero-glass/system/recycle-bin.svg" alt="">Papelera</button>' +
      (diskItems.length ? '<div class="mks-side-title">Unidades</div>' : '') +
      diskItems.map((place) => (
        '<button type="button" class="mks-place' + (state.path === place.path ? ' active' : '') +
        (place.locked ? ' locked' : '') + '" data-place="' + escapeHtml(place.path) + '"' +
        (place.locked ? ' title="' + escapeHtml(place.reason) + '"' : '') + '>' +
        '<img src="/icons/mks-aero/' + (place.locked ? 'security.svg' : place.icon) + '" alt="">' + escapeHtml(place.label) +
        (place.locked ? '<small class="mks-place-lock">🔒 Sin acceso</small>' : '') + '</button>'
      )).join('');
  }

  function renderEntries() {
    const root = windowElement();
    const container = $('#mksFsEntries', root);
    if (!container) return;
    if (!state.entries.length) {
      container.innerHTML = '<div class="mks-fs-empty">' +
        (state.query ? 'No hay coincidencias para «' + escapeHtml(state.query) + '»' : 'Esta carpeta está vacía') +
        '</div>';
      return;
    }
    if (state.view === 'icons') {
      container.className = 'mks-fs-entries mks-fs-icons';
      container.innerHTML = state.entries.map((entry) => (
        '<div class="mks-fs-tile' + (state.selection.has(entry.path) ? ' selected' : '') + '" tabindex="0" draggable="true" data-entry="' + escapeHtml(entry.path) + '">' +
        '<img src="' + iconFor(entry) + '" alt=""><span>' + escapeHtml(entry.name) + '</span>' +
        '<small>' + (entry.is_dir ? 'Carpeta' : formatBytes(entry.size)) + '</small></div>'
      )).join('');
      return;
    }
    container.className = 'mks-fs-entries mks-fs-details';
    container.innerHTML =
      '<div class="mks-fs-row mks-fs-head"><span>Nombre</span><span>Tamaño</span><span>Modificado</span><span>Tipo</span></div>' +
      state.entries.map((entry) => (
        '<div class="mks-fs-row' + (state.selection.has(entry.path) ? ' selected' : '') + '" tabindex="0" draggable="true" data-entry="' + escapeHtml(entry.path) + '">' +
        '<span class="mks-fs-name"><img src="' + iconFor(entry) + '" alt="">' +
        (entry.is_symlink ? '<i class="mks-link" title="Enlace simbólico">↗</i>' : '') +
        escapeHtml(entry.name) + '</span>' +
        '<span>' + (entry.is_dir ? '—' : formatBytes(entry.size)) + '</span>' +
        '<span>' + escapeHtml(formatDate(entry.mtime)) + '</span>' +
        '<span>' + escapeHtml(fileType(entry)) + '</span></div>'
      )).join('');
  }

  function selectionSummary() {
    const count = state.selection.size;
    if (!count) return '';
    const names = Array.from(state.selection).map((path) => path.split('/').pop());
    if (count === 1) return ' · 1 seleccionado: ' + names[0];
    return ' · ' + count + ' elementos seleccionados';
  }

  async function load(path, options) {
    const settings = options || {};
    const root = windowElement();
    if (!root) return;
    if (settings.push !== false && path !== state.path) {
      state.history = state.history.slice(0, state.index + 1);
      state.history.push(path);
      state.index = state.history.length - 1;
    }
    state.path = path;
    state.selection.clear();
    state.anchor = null;
    state.query = '';
    const search = $('#mksFsSearch', root);
    if (search) search.value = '';
    state.loading = true;
    updateChrome();
    const area = $('#mksFsEntries', root);
    if (area) area.innerHTML = '<div class="mks-fs-empty">Cargando…</div>';
    setStatus('Consultando ' + path + '…');
    const ticket = ++state.request;
    try {
      const data = await api('/api/fs/list?path=' + encodeURIComponent(path) +
        '&sort=' + encodeURIComponent(state.sort) + '&order=' + encodeURIComponent(state.order));
      if (ticket !== state.request) return;
      state.entries = (Array.isArray(data.entries) ? data.entries : []).filter(function(entry){return (window.mksSettings&&window.mksSettings.get("explorerHidden"))||entry.name.indexOf(".")!==0});
      state.loading = false;
      renderEntries();
      updateChrome();
      setStatus(state.entries.length + (state.entries.length === 1 ? ' elemento' : ' elementos') + ' · ' + state.path);
    } catch (error) {
      if (ticket !== state.request) return;
      state.loading = false;
      state.entries = [];
      if (area) area.innerHTML = '<div class="mks-fs-empty mks-error">' + escapeHtml(error.message) +
        '<br><button type="button" class="mks-fs-retry" data-fs="retry">Reintentar</button></div>';
      updateChrome();
      const denied = /Permission denied|os error 13|Ruta no permitida|no está disponible/i.test(error.message || '');
      setStatus(denied
        ? 'Sin permiso para leer esta carpeta. El servicio MKS se ejecuta con el usuario «ubuntu» y solo puede leer lo que ese usuario tenga permitido.'
        : error.message, true);
    }
  }

  function navigate(path, options) {
    if (state.trashView) { state.trashView = false; setTrashChrome(false); }
    return load(path, options || {});
  }

  function applySelectionClasses() {
    const root = windowElement();
    if (!root) return;
    $$('[data-entry]', root).forEach((element) => {
      element.classList.toggle('selected', state.selection.has(element.dataset.entry));
    });
  }

  function selectEntry(entry, event) {
    if (!entry) return;
    const additive = event && (event.ctrlKey || event.metaKey);
    const range = event && event.shiftKey && state.anchor;
    if (range) {
      const from = state.entries.findIndex((item) => item.path === state.anchor);
      const to = state.entries.findIndex((item) => item.path === entry.path);
      if (from >= 0 && to >= 0) {
        if (!additive) state.selection.clear();
        const [start, end] = from < to ? [from, to] : [to, from];
        state.entries.slice(start, end + 1).forEach((item) => state.selection.add(item.path));
      }
    } else if (additive) {
      if (state.selection.has(entry.path)) state.selection.delete(entry.path);
      else state.selection.add(entry.path);
      state.anchor = entry.path;
    } else {
      state.selection.clear();
      state.selection.add(entry.path);
      state.anchor = entry.path;
    }
    // Solo se actualizan las clases: un re-render completo rompería el doble clic.
    applySelectionClasses();
    setStatus(state.entries.length + (state.entries.length === 1 ? ' elemento' : ' elementos') + selectionSummary());
  }

  function selectedEntries() {
    return state.entries.filter((entry) => state.selection.has(entry.path));
  }

  function openEntry(entry) {
    if (!entry) return;
    if (entry.is_dir) {
      navigate(entry.path);
      return;
    }
    const extension = (entry.ext || '').toLowerCase();
    if (['txt', 'md', 'log', 'csv', 'json', 'yaml', 'yml', 'toml', 'ini', 'conf', 'sh', 'py', 'js', 'css', 'html', 'xml', 'rs', 'c', 'h', 'cpp', 'service'].includes(extension)) {
      openEditor(entry);
      return;
    }
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(extension)) {
      openViewer(entry);
      return;
    }
    const link = document.createElement('a');
    link.href = '/api/fs/download?path=' + encodeURIComponent(entry.path);
    link.download = entry.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  /* ---------------------- Editor y visor ---------------------- */

  function ensureOverlay(id) {
    let overlay = document.getElementById(id);
    if (overlay) overlay.remove();
    overlay = document.createElement('div');
    overlay.id = id;
    overlay.className = 'mks-app-overlay';
    document.body.appendChild(overlay);
    return overlay;
  }

  async function openEditor(entry) {
    const overlay = ensureOverlay('mksFileEditor');
    overlay.innerHTML =
      '<div class="mks-app-window mks-editor-window">' +
      '<div class="mks-app-title"><img src="/icons/aero-glass/folders/folder-documents.svg" alt="">' +
      '<strong>' + escapeHtml(entry.name) + '</strong>' +
      '<button type="button" class="mks-app-close" data-editor-close aria-label="Cerrar">×</button></div>' +
      '<div class="mks-editor-path" title="' + escapeHtml(entry.path) + '">' + escapeHtml(entry.path) + '</div>' +
      '<textarea class="mks-editor-area" spellcheck="false"></textarea>' +
      '<div class="mks-editor-status">Cargando…</div>' +
      '<div class="mks-app-actions"><button type="button" class="mks-btn" data-editor-close>Cerrar</button>' +
      '<button type="button" class="mks-btn primary" data-editor-save>Guardar</button></div></div>';
    const area = $('.mks-editor-area', overlay);
    const status = $('.mks-editor-status', overlay);
    const saveButton = $('[data-editor-save]', overlay);
    let dirty = false;
    try {
      const data = await api('/api/fs/file?path=' + encodeURIComponent(entry.path));
      if (data.binary) {
        status.textContent = 'Archivo binario: no se puede editar como texto.';
        saveButton.disabled = true;
        return;
      }
      if (data.too_large) {
        status.textContent = 'El archivo es demasiado grande para editarlo en el navegador.';
        saveButton.disabled = true;
        return;
      }
      area.value = data.content || '';
      status.textContent = data.size ? formatBytes(data.size) + ' · ' + (data.mtime ? formatDate(data.mtime) : '') : 'Archivo vacío';
    } catch (error) {
      status.textContent = 'No se pudo abrir el archivo: ' + error.message;
      status.classList.add('mks-error');
      saveButton.disabled = true;
      return;
    }
    area.addEventListener('input', () => {
      dirty = true;
      status.textContent = 'Modificado sin guardar';
    });
    const save = async () => {
      saveButton.disabled = true;
      status.textContent = 'Guardando…';
      try {
        await action({ action: 'write', path: entry.path, content: area.value });
        dirty = false;
        status.textContent = 'Guardado correctamente';
        toast('Archivo guardado.');
        await load(state.path, { push: false });
      } catch (error) {
        status.textContent = 'No se pudo guardar: ' + error.message;
        status.classList.add('mks-error');
        toast('No se pudo guardar el archivo: ' + error.message, 'error');
      } finally {
        saveButton.disabled = false;
      }
    };
    saveButton.addEventListener('click', save);
    area.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        save();
      }
    });
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay || event.target.closest('[data-editor-close]')) {
        if (dirty && !window.mksAeroAsk) return;
        overlay.remove();
      }
    });
    area.focus();
  }

  function openViewer(entry) {
    const overlay = ensureOverlay('mksFileViewer');
    overlay.innerHTML =
      '<div class="mks-app-window mks-viewer-window">' +
      '<div class="mks-app-title"><img src="' + iconFor(entry) + '" alt="">' +
      '<strong>' + escapeHtml(entry.name) + '</strong>' +
      '<a class="mks-app-download" href="/api/fs/download?path=' + encodeURIComponent(entry.path) + '" download>Descargar</a>' +
      '<button type="button" class="mks-app-close" data-viewer-close aria-label="Cerrar">×</button></div>' +
      '<div class="mks-viewer-body"><img src="/api/fs/download?path=' + encodeURIComponent(entry.path) + '" alt="' + escapeHtml(entry.name) + '"></div>' +
      '<div class="mks-app-actions"><button type="button" class="mks-btn" data-viewer-close>Cerrar</button></div></div>';
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay || event.target.closest('[data-viewer-close]')) overlay.remove();
    });
  }

  function showProperties(entry) {
    const overlay = ensureOverlay('mksFileProperties');
    const rows = [
      ['Nombre', entry.name],
      ['Ubicación', entry.path],
      ['Tipo', fileType(entry)],
      ['Tamaño', entry.is_dir ? 'Carpeta' : formatBytes(entry.size)],
      ['Modificado', formatDate(entry.mtime)],
      ['Permisos', entry.mode ? '0' + entry.mode : '—'],
      ['Enlace simbólico', entry.is_symlink ? 'Sí' : 'No'],
    ];
    overlay.innerHTML =
      '<div class="mks-app-window mks-properties-window">' +
      '<div class="mks-app-title"><img src="' + iconFor(entry) + '" alt="">' +
      '<strong>Propiedades</strong>' +
      '<button type="button" class="mks-app-close" data-properties-close aria-label="Cerrar">×</button></div>' +
      '<div class="mks-properties-grid">' +
      rows.map((row) => '<span>' + escapeHtml(row[0]) + '</span><strong>' + escapeHtml(row[1]) + '</strong>').join('') +
      '</div><div class="mks-app-actions"><button type="button" class="mks-btn" data-properties-close>Cerrar</button></div></div>';
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay || event.target.closest('[data-properties-close]')) overlay.remove();
    });
  }

  /* ---------------------- Acciones ---------------------- */

  async function createFolder() {
    const name = window.mksAeroInput
      ? await window.mksAeroInput('Nueva carpeta', 'Escribí el nombre de la carpeta que querés crear en ' + state.path, '', 'Nombre de carpeta')
      : null;
    if (name === null || !name.trim()) return;
    try {
      await action({ action: 'mkdir', path: state.path, name: name.trim() });
      toast('Carpeta «' + name.trim() + '» creada.');
      await load(state.path, { push: false });
    } catch (error) {
      toast('No se pudo crear la carpeta: ' + error.message, 'error');
    }
  }

  async function createFile() {
    const name = window.mksAeroInput
      ? await window.mksAeroInput('Nuevo archivo', 'Escribí el nombre del archivo que querés crear en ' + state.path, '', 'Nombre de archivo')
      : null;
    if (name === null || !name.trim()) return;
    try {
      await action({ action: 'newfile', path: state.path, name: name.trim(), content: '' });
      toast('Archivo «' + name.trim() + '» creado.');
      await load(state.path, { push: false });
    } catch (error) {
      toast('No se pudo crear el archivo: ' + error.message, 'error');
    }
  }

  async function renameEntry(entry) {
    const name = window.mksAeroInput
      ? await window.mksAeroInput('Cambiar nombre', 'Escribí el nuevo nombre.', entry.name, 'Nuevo nombre')
      : null;
    if (name === null || !name.trim() || name.trim() === entry.name) return;
    try {
      await action({ action: 'rename', path: entry.path, name: name.trim() });
      toast('Elemento renombrado.');
      await load(state.path, { push: false });
    } catch (error) {
      toast('No se pudo renombrar: ' + error.message, 'error');
    }
  }

  /* ---------------------- Arrastrar y soltar ---------------------- */

  let dragState = null;

  function draggableElement(target) {
    return target && target.closest
      ? target.closest('.mks-fs-row[data-entry],.mks-fs-tile[data-entry]')
      : null;
  }

  function entryByPath(path) {
    return state.entries.find((item) => item.path === path) || null;
  }

  function clearDragMarks() {
    $$('.mks-fs-dragging,.mks-fs-drop-target').forEach((element) => {
      element.classList.remove('mks-fs-dragging', 'mks-fs-drop-target');
    });
  }

  async function moveEntryTo(sourcePath, destinationPath) {
    if (!sourcePath || !destinationPath || sourcePath === destinationPath) return;
    if (destinationPath.indexOf(sourcePath + '/') === 0) {
      toast('No se puede mover una carpeta dentro de sí misma.', 'error');
      return;
    }
    const source = entryByPath(sourcePath);
    const name = source ? source.name : sourcePath.split('/').pop();
    const accepted = window.mksAeroAsk
      ? await window.mksAeroAsk('Mover elemento', '¿Mover «' + name + '» a la carpeta «' + destinationPath.split('/').pop() + '»?', 'Mover')
      : true;
    if (!accepted) return;
    try {
      await action({ action: 'move', path: sourcePath, destination: destinationPath });
      toast('«' + name + '» se movió a «' + destinationPath.split('/').pop() + '».');
      await load(state.path, { push: false });
    } catch (error) {
      toast('No se pudo mover el elemento: ' + error.message, 'error');
    }
  }

  function bindDragAndDrop(root) {
    if (!root || root.dataset.mksDragBound === '1') return;
    root.dataset.mksDragBound = '1';
    root.addEventListener('dragstart', (event) => {
      const element = draggableElement(event.target);
      if (!element) return;
      const path = element.dataset.entry;
      const entry = entryByPath(path);
      dragState = { path, name: entry ? entry.name : path.split('/').pop() };
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', path);
        event.dataTransfer.setData('application/x-mks-path', path);
      }
      element.classList.add('mks-fs-dragging');
    });
    root.addEventListener('dragend', () => {
      clearDragMarks();
      dragState = null;
    });
    root.addEventListener('dragover', (event) => {
      const element = draggableElement(event.target);
      if (!element || !dragState) return;
      const entry = entryByPath(element.dataset.entry);
      if (!entry || !entry.is_dir || element.dataset.entry === dragState.path) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      element.classList.add('mks-fs-drop-target');
    });
    root.addEventListener('dragleave', (event) => {
      const element = draggableElement(event.target);
      if (element && !element.contains(event.relatedTarget)) element.classList.remove('mks-fs-drop-target');
    });
    root.addEventListener('drop', async (event) => {
      const element = draggableElement(event.target);
      if (!element || !dragState) return;
      const entry = entryByPath(element.dataset.entry);
      if (!entry || !entry.is_dir) return;
      event.preventDefault();
      event.stopPropagation();
      const source = dragState.path;
      const destination = element.dataset.entry;
      clearDragMarks();
      dragState = null;
      await moveEntryTo(source, destination);
    });
  }

  function bindTrashDropTargets() {
    if (document.documentElement.dataset.mksTrashDropBound === '1') return;
    document.documentElement.dataset.mksTrashDropBound = '1';
    document.addEventListener('dragover', (event) => {
      const target = event.target.closest && event.target.closest('.mks-place-trash,#win-trash');
      if (!target || !dragState) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      target.classList.add('mks-fs-drop-target');
    });
    document.addEventListener('dragleave', (event) => {
      const target = event.target.closest && event.target.closest('.mks-place-trash,#win-trash');
      if (target && !target.contains(event.relatedTarget)) target.classList.remove('mks-fs-drop-target');
    });
    document.addEventListener('drop', async (event) => {
      const target = event.target.closest && event.target.closest('.mks-place-trash,#win-trash');
      if (!target || !dragState) return;
      event.preventDefault();
      event.stopPropagation();
      const source = dragState.path;
      const name = dragState.name;
      clearDragMarks();
      dragState = null;
      await trashEntries([{ path: source, name: name }]);
    });
  }

  async function trashEntries(entries) {
    if (!entries.length) return;
    const label = entries.length === 1 ? '«' + entries[0].name + '»' : entries.length + ' elementos';
    const accepted = window.mksAeroAsk
      ? await window.mksAeroAsk('Papelera de reciclaje', '¿Mover ' + label + ' a la Papelera? Podés restaurarlos después.', 'Mover a la Papelera')
      : false;
    if (!accepted) return;
    let moved = 0;
    for (const entry of entries) {
      try {
        await action({ action: 'trash', path: entry.path });
        moved += 1;
      } catch (error) {
        toast('No se pudo mover «' + entry.name + '»: ' + error.message, 'error');
      }
    }
    if (moved) toast(moved + (moved === 1 ? ' elemento movido a la Papelera.' : ' elementos movidos a la Papelera.'));
    await load(state.path, { push: false });
    refreshDesktopTrashIcon(-1);
    if (window.mksDesktop && typeof window.mksDesktop.refreshTrash === 'function') window.mksDesktop.refreshTrash();
  }

  async function paste() {
    if (!state.clipboard) return;
    const entries = state.clipboard.entries || [];
    const destination = state.clipboard.mode === 'cut'
      ? state.path
      : (state.clipboard.destination || state.path);
    for (const entry of entries) {
      try {
        await action({
          action: state.clipboard.mode === 'cut' ? 'move' : 'copy',
          path: entry.path,
          destination: destination,
        });
      } catch (error) {
        toast('No se pudo pegar «' + entry.name + '»: ' + error.message, 'error');
      }
    }
    if (state.clipboard.mode === 'cut') state.clipboard = null;
    toast('Operación completada.');
    await load(state.path, { push: false });
  }

  function openContextMenu(event, entry) {
    document.getElementById('mksFsContext')?.remove();
    const menu = document.createElement('div');
    menu.id = 'mksFsContext';
    menu.className = 'mks-context-menu';
    const items = [];
    if (entry) {
      items.push(['Abrir', () => openEntry(entry)]);
      if (entry.is_dir) items.push(['Abrir en Terminal', () => {
        window.dispatchEvent(new CustomEvent('mks:terminal-command', { detail: 'cd ' + JSON.stringify(entry.path) }));
        window.dispatchEvent(new CustomEvent('mks:open-terminal'));
      }]);
      items.push(['Copiar', () => { state.clipboard = { mode: 'copy', entries: selectedEntries().length ? selectedEntries() : [entry] }; toast('Copiado.'); }]);
      items.push(['Cortar', () => { state.clipboard = { mode: 'cut', entries: selectedEntries().length ? selectedEntries() : [entry] }; toast('Cortado.'); }]);
      items.push(['Propiedades', () => showProperties(entry)]);
      items.push(null);
    }
    items.push(['Pegar', () => paste()]);
    items.push(['Nueva carpeta', () => createFolder()]);
    items.push(['Nuevo archivo', () => createFile()]);
    if (entry) {
      items.push(null);
      items.push(['Cambiar nombre', () => renameEntry(entry)]);
      items.push(['Enviar a la Papelera', () => trashEntries(selectedEntries().length ? selectedEntries() : [entry])]);
    }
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
      button.addEventListener('click', () => { menu.remove(); item[1](); });
      menu.appendChild(button);
    });
    document.body.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(event.clientX, innerWidth - rect.width - 6)) + 'px';
    menu.style.top = Math.max(4, Math.min(event.clientY, innerHeight - rect.height - 6)) + 'px';
    const close = (event) => {
      if (!menu.contains(event.target)) {
        menu.remove();
        document.removeEventListener('pointerdown', close, true);
      }
    };
    setTimeout(() => document.addEventListener('pointerdown', close, true), 0);
  }

  /* ---------------------- Búsqueda ---------------------- */

  async function runSearch(query) {
    state.query = query;
    const root = windowElement();
    const area = $('#mksFsEntries', root);
    if (!area) return;
    if (!query.trim()) {
      await load(state.path, { push: false });
      return;
    }
    state.loading = true;
    updateChrome();
    area.innerHTML = '<div class="mks-fs-empty">Buscando…</div>';
    try {
      const data = await api('/api/fs/search?path=' + encodeURIComponent(state.path) + '&q=' + encodeURIComponent(query));
      const results = Array.isArray(data.results) ? data.results : [];
      state.entries = results.map((result) => ({
        name: result.name,
        path: result.path,
        is_dir: result.is_dir,
        is_symlink: false,
        size: 0,
        mtime: 0,
        ext: '',
      }));
      state.loading = false;
      renderEntries();
      updateChrome();
      setStatus(results.length + ' resultados para «' + query + '»' + (data.truncated ? ' (búsqueda truncada)' : ''));
    } catch (error) {
      state.loading = false;
      area.innerHTML = '<div class="mks-fs-empty mks-error">' + escapeHtml(error.message) + '</div>';
      setStatus('Error en la búsqueda: ' + error.message, true);
    }
  }

  /* ---------------------- Papelera integrada ---------------------- */

  function refreshDesktopTrashIcon(count) {
    const img = document.querySelector('.shortcut[data-open="trash"] .ico img');
    if (!img) return;
    // Si no se indica el numero, se consulta el estado real de la Papelera.
    if (count < 0) {
      if (typeof window.refreshTrashDesktopIcon === 'function') {
        window.refreshTrashDesktopIcon();
        return;
      }
      api('/api/fs/trash').then((data) => {
        const items = Array.isArray(data.items) ? data.items : [];
        refreshDesktopTrashIcon(items.length);
      }).catch(() => { /* se conserva el icono actual */ });
      return;
    }
    const full = count > 0;
    const pack = (window.mksSettings && window.mksSettings.get('iconPack') === 'compact') ? 'mks-compact' : 'mks-aero';
    const src = full
      ? (window.mksIcon ? window.mksIcon('trashFull') : '/icons/aero-glass/system/recycle-bin-full.svg')
      : (window.mksIcon ? window.mksIcon('trash') : '/icons/aero-glass/system/recycle-bin.svg');
    if (!img.src.endsWith(src)) img.src = src;
    img.alt = full ? 'Papelera con elementos' : 'Papelera vacía';
  }

  function setTrashChrome(active) {
    const root = windowElement();
    if (!root) return;
    const pathLabel = $('#mksFsPath', root);
    if (pathLabel) pathLabel.textContent = active ? 'Papelera de reciclaje' : state.path;
    const crumbs = $('#mksFsCrumbs', root);
    if (crumbs) {
      crumbs.innerHTML = active ? '<span class="mks-crumb mks-crumb-static">Papelera de reciclaje</span>' : '';
    }
    const back = $('[data-fs="back"]', root);
    const forward = $('[data-fs="forward"]', root);
    const up = $('[data-fs="up"]', root);
    if (back) back.disabled = active || state.index <= 0;
    if (forward) forward.disabled = active || state.index >= state.history.length - 1;
    if (up) up.disabled = active || state.path === '/';
    const search = $('#mksFsSearch', root);
    if (search) {
      search.disabled = active;
      search.placeholder = active ? 'La búsqueda no está disponible en la Papelera' : 'Buscar en ' + (state.path === '/' ? 'el disco' : state.path);
    }
    $$('[data-fs="new-folder"],[data-fs="new-file"],[data-fs="paste"],[data-fs="view"]', root).forEach((button) => {
      button.disabled = active;
    });
    const trashButton = $('.mks-place-trash', root);
    if (trashButton) trashButton.classList.toggle('active', active);
    if (!active) renderBreadcrumbs();
  }

  async function openTrashView() {
    const root = windowElement();
    if (!root) return;
    state.trashView = true;
    state.selection.clear();
    state.query = '';
    const search = $('#mksFsSearch', root);
    if (search) search.value = '';
    setTrashChrome(true);
    const area = $('#mksFsEntries', root);
    if (area) area.innerHTML = '<div class="mks-fs-empty">Cargando la Papelera…</div>';
    setStatus('Consultando la Papelera…');
    const ticket = ++state.request;
    try {
      const data = await api('/api/fs/trash');
      if (ticket !== state.request || !state.trashView) return;
      const items = Array.isArray(data.items) ? data.items : [];
      renderTrashEntries(items);
      refreshDesktopTrashIcon(items.length);
      setStatus(items.length + (items.length === 1 ? ' elemento' : ' elementos') + ' · Papelera real del servidor');
    } catch (error) {
      if (ticket !== state.request || !state.trashView) return;
      if (area) area.innerHTML = '<div class="mks-fs-empty mks-error">' + escapeHtml(error.message) +
        '<br><button type="button" class="mks-fs-retry" data-fs="retry">Reintentar</button></div>';
      setStatus('No se pudo consultar la Papelera: ' + error.message, true);
    }
  }

  function renderTrashEntries(items) {
    const root = windowElement();
    const area = $('#mksFsEntries', root);
    if (!area) return;
    if (!items.length) {
      area.className = 'mks-fs-entries';
      area.innerHTML = '<div class="mks-fs-empty"><img src="/icons/aero-glass/system/recycle-bin.svg" width="72" height="72" alt="">' +
        '<br><strong>La Papelera está vacía</strong><br><span>Los elementos que elimines aparecerán aquí con su ubicación original.</span></div>';
      return;
    }
    area.className = 'mks-fs-entries mks-fs-trash';
    area.innerHTML =
      '<div class="mks-fs-trash-head"><strong>' + items.length + (items.length === 1 ? ' elemento eliminado' : ' elementos eliminados') + '</strong>' +
      '<button type="button" class="mks-btn danger" data-fs-trash-empty>Vaciar Papelera</button></div>' +
      items.map((item) => (
        '<div class="mks-fs-trash-item" data-trash-id="' + escapeHtml(item.id) + '">' +
        '<img src="' + (item.is_dir ? (window.mksIcon ? window.mksIcon('folder') : '/icons/aero-glass/folders/folder.svg') : (window.mksIcon ? window.mksIcon('file') : '/icons/aero-glass/files/file.svg')) + '" alt="">' +
        '<div class="mks-fs-trash-info"><strong>' + escapeHtml(item.name || 'Elemento') + '</strong>' +
        '<small>' + escapeHtml(item.original_path || 'Ubicación desconocida') + '</small>' +
        '<small>Eliminado: ' + escapeHtml(formatDate(item.deleted_at)) + '</small></div>' +
        '<button type="button" class="mks-btn" data-fs-trash-restore="' + escapeHtml(item.id) + '" data-trash-name="' + escapeHtml(item.name || 'Elemento') + '">Restaurar</button>' +
        '<button type="button" class="mks-btn danger" data-fs-trash-delete="' + escapeHtml(item.id) + '" data-trash-name="' + escapeHtml(item.name || 'Elemento') + '">Eliminar definitivamente</button>' +
        '</div>'
      )).join('');
  }

  function trashRequest(endpoint, id) {
    return api(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ id }),
    });
  }

  async function restoreTrashItem(id, name) {
    const accepted = window.mksAeroAsk
      ? await window.mksAeroAsk('Papelera de reciclaje', '¿Restaurar «' + name + '» en su ubicación original?', 'Restaurar')
      : false;
    if (!accepted) return;
    try {
      await trashRequest('/api/fs/trash/restore', id);
      toast('«' + name + '» restaurado en su ubicación original.');
      await openTrashView();
    } catch (error) {
      toast('No se pudo restaurar: ' + error.message, 'error');
    }
  }

  async function deleteTrashItem(id, name) {
    const accepted = window.mksAeroAsk
      ? await window.mksAeroAsk('Eliminar definitivamente', '¿Eliminar «' + name + '» de forma permanente? Esta acción no se puede deshacer.', 'Eliminar definitivamente')
      : false;
    if (!accepted) return;
    try {
      await trashRequest('/api/fs/trash/delete', id);
      toast('«' + name + '» eliminado definitivamente.');
      await openTrashView();
    } catch (error) {
      toast('No se pudo eliminar: ' + error.message, 'error');
    }
  }

  async function emptyTrash() {
    let items = [];
    try {
      const data = await api('/api/fs/trash');
      items = Array.isArray(data.items) ? data.items : [];
    } catch (error) {
      toast('No se pudo consultar la Papelera: ' + error.message, 'error');
      return;
    }
    if (!items.length) { toast('La Papelera ya está vacía.'); return; }
    const accepted = window.mksAeroAsk
      ? await window.mksAeroAsk('Vaciar Papelera', '¿Eliminar definitivamente los ' + items.length + ' elementos de la Papelera? Esta acción no se puede deshacer.', 'Vaciar Papelera')
      : false;
    if (!accepted) return;
    let removed = 0;
    for (const item of items) {
      try {
        await trashRequest('/api/fs/trash/delete', item.id);
        removed += 1;
      } catch (error) {
        toast('No se pudo eliminar «' + (item.name || item.id) + '»: ' + error.message, 'error');
      }
    }
    toast(removed + (removed === 1 ? ' elemento eliminado definitivamente.' : ' elementos eliminados definitivamente.'));
    await openTrashView();
  }

  /* ---------------------- Eventos ---------------------- */

  function bind(root) {
    if (root.dataset.mksFsBound === '1') return;
    root.dataset.mksFsBound = '1';
    bindDragAndDrop(root);
    bindTrashDropTargets();
    refreshDesktopTrashIcon(-1);

    root.addEventListener('click', (event) => {
      const crumb = event.target.closest('[data-crumb]');
      if (crumb) { navigate(crumb.dataset.crumb); return; }

      const place = event.target.closest('[data-place]');
      if (place) {
        if (place.classList.contains('locked')) {
          toast('Sin permiso para abrir este punto de montaje. ' + (place.title || '') + ' El servicio MKS se ejecuta con el usuario «ubuntu» y solo puede leer lo que ese usuario tenga permitido.', 'error');
          return;
        }
        navigate(place.dataset.place);
        return;
      }

      if (event.target.closest('[data-trash-open]')) {
        openTrashView();
        return;
      }

      const control = event.target.closest('[data-fs]');
      if (control) {
        const kind = control.dataset.fs;
        if (kind === 'back' && state.index > 0) {
          state.index -= 1;
          load(state.history[state.index], { push: false });
        } else if (kind === 'forward' && state.index < state.history.length - 1) {
          state.index += 1;
          load(state.history[state.index], { push: false });
        } else if (kind === 'up' && state.path !== '/') {
          const parent = state.path.split('/').slice(0, -1).join('/') || '/';
          navigate(parent);
        } else if (kind === 'retry') {
          if (state.trashView) openTrashView();
          else load(state.path, { push: false });
        } else if (kind === 'refresh') {
          load(state.path, { push: false });
        } else if (kind === 'new-folder') {
          createFolder();
        } else if (kind === 'new-file') {
          createFile();
        } else if (kind === 'view') {
          state.view = state.view === 'details' ? 'icons' : 'details';
          renderEntries();
        } else if (kind === 'paste') {
          paste();
        } else if (kind === 'trash') {
          openTrashView();
        }
        return;
      }

      const trashEmptyButton = event.target.closest('[data-fs-trash-empty]');
      if (trashEmptyButton) { emptyTrash(); return; }
      const trashRestoreButton = event.target.closest('[data-fs-trash-restore]');
      if (trashRestoreButton) { restoreTrashItem(trashRestoreButton.dataset.fsTrashRestore, trashRestoreButton.dataset.trashName || 'Elemento'); return; }
      const trashDeleteButton = event.target.closest('[data-fs-trash-delete]');
      if (trashDeleteButton) { deleteTrashItem(trashDeleteButton.dataset.fsTrashDelete, trashDeleteButton.dataset.trashName || 'Elemento'); return; }

      const entryElement = event.target.closest('[data-entry]');
      if (entryElement) {
        const entry = state.entries.find((item) => item.path === entryElement.dataset.entry);
        selectEntry(entry, event);
        return;
      }

      const empty = event.target.closest('#mksFsEntries');
      if (empty) {
        state.selection.clear();
        applySelectionClasses();
        setStatus(state.entries.length + ' elementos · ' + state.path);
      }
    });

    root.addEventListener('dblclick', (event) => {
      const entryElement = event.target.closest('[data-entry]');
      if (!entryElement) return;
      const entry = state.entries.find((item) => item.path === entryElement.dataset.entry);
      openEntry(entry);
    });

    root.addEventListener('contextmenu', (event) => {
      const entryElement = event.target.closest('[data-entry]');
      if (!entryElement) return;
      event.preventDefault();
      const entry = state.entries.find((item) => item.path === entryElement.dataset.entry);
      if (entry && !state.selection.has(entry.path)) selectEntry(entry, event);
      openContextMenu(event, entry);
    });

    const search = $('#mksFsSearch', root);
    if (search) {
      let timer = null;
      search.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => runSearch(search.value), 350);
      });
      search.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { clearTimeout(timer); runSearch(search.value); }
        if (event.key === 'Escape') { search.value = ''; runSearch(''); }
      });
    }

    root.addEventListener('keydown', (event) => {
      const tag = (event.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        state.entries.forEach((entry) => state.selection.add(entry.path));
        applySelectionClasses();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
        const entries = selectedEntries();
        if (entries.length) { state.clipboard = { mode: 'copy', entries }; toast('Copia: ' + entries.length + ' elementos.'); }
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'x') {
        const entries = selectedEntries();
        if (entries.length) { state.clipboard = { mode: 'cut', entries }; toast('Corte: ' + entries.length + ' elementos.'); }
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
        event.preventDefault();
        paste();
        return;
      }
      if (event.key === 'Delete') {
        const entries = selectedEntries();
        if (entries.length) { event.preventDefault(); trashEntries(entries); }
        return;
      }
      if (event.key === 'F2') {
        const entries = selectedEntries();
        if (entries.length === 1) renameEntry(entries[0]);
        return;
      }
      if (event.key === 'Enter') {
        const entries = selectedEntries();
        if (entries.length === 1) openEntry(entries[0]);
        return;
      }
      if (event.key === 'Backspace') {
        event.preventDefault();
        const parent = state.path.split('/').slice(0, -1).join('/') || '/';
        navigate(parent);
      }
    });
  }

  async function loadDisks() {
    try {
      const data = await api('/api/fs/disks');
      state.disks = Array.isArray(data.disks) ? data.disks : [];
    } catch (error) {
      state.disks = [];
    }
    try {
      const home = await api('/api/fs/list?path=' + encodeURIComponent(homePath()));
      const dirs = {};
      (home.entries || []).forEach((entry) => { if (entry.is_dir) dirs[entry.path] = true; });
      state.dirs = dirs;
    } catch (error) {
      state.dirs = {};
    }
  }

  window.addEventListener("mks:explorer-navigate", (event) => {
    if (typeof event.detail !== "string" || !event.detail) return;
    navigate(event.detail);
  });

  window.mksExplorer = {
    async open(root) {
      if (!root) return;
      bind(root);
      if (state.trashView) { openTrashView(); return; }
      if (window.mksSettings) {
        state.view = window.mksSettings.get('explorerView');
        state.sort = window.mksSettings.get('explorerSort');
        state.order = window.mksSettings.get('explorerOrder');
      }
      await loadDisks();
      renderSidebar();
      if (!root.dataset.mksFsLoaded) {
        root.dataset.mksFsLoaded = '1';
        await navigate(homePath(), { push: false });
      } else {
        updateChrome();
        renderEntries();
      }
    },
    refresh: () => (state.trashView ? openTrashView() : load(state.path, { push: false })),
    navigateTo: (target) => navigate(target),
    openTrash: () => openTrashView(),
    refreshIfTrash: () => { if (state.trashView) openTrashView(); },
    state,
  };
})();
