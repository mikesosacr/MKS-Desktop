/* MKS_ICONS_V1 — Mapa central de iconos (pack Aero Glass, CC0).
 * Un unico lugar decide que icono corresponde a cada app, lugar o estado.
 * Todos los modulos usan window.mksIcon('nombre') en lugar de fijar rutas.
 */
(function () {
  'use strict';

  const MAP = {
    // Aplicaciones del escritorio
    files: 'folders/folder-desktop.svg',
    system: 'devices/computer.svg',
    monitor: 'system/task-manager.svg',
    terminal: 'system/terminal.svg',
    about: 'actions/info.svg',
    browser: 'network/browser.svg',
    network: 'devices/router.svg',
    audio: 'media/volume.svg',
    trash: 'system/recycle-bin.svg',
    trashFull: 'system/recycle-bin-full.svg',
    settings: 'system/control-panel.svg',
    calculator: 'system/calculator.svg',
    notepad: 'system/notepad.svg',
    calendar: 'system/calendar.svg',
    notepad: 'system/notepad.svg',
    paint: 'system/paint.svg',
    taskmanager: 'system/task-manager.svg',
    // Lugares y carpetas
    folder: 'folders/folder.svg',
    folderDesktop: 'folders/folder-desktop.svg',
    folderOpen: 'folders/folder-open.svg',
    folderCode: 'folders/folder-code.svg',
    folderDocuments: 'folders/folder-documents.svg',
    folderDownloads: 'folders/folder-downloads.svg',
    folderMusic: 'folders/folder-music.svg',
    folderPictures: 'folders/folder-pictures.svg',
    folderVideos: 'folders/folder-videos.svg',
    folderNetwork: 'folders/folder-network.svg',
    folderUser: 'folders/folder-user.svg',
    folderLocked: 'folders/folder-locked.svg',
    // Acciones
    add: 'actions/add.svg',
    delete: 'actions/delete.svg',
    edit: 'actions/edit.svg',
    refresh: 'actions/refresh.svg',
    search: 'system/search.svg',
    help: 'actions/help.svg',
    info: 'actions/info.svg',
    error: 'actions/error.svg',
    ok: 'actions/ok.svg',
    upload: 'actions/upload.svg',
    download: 'actions/download.svg',
    view: 'actions/view.svg',
    menu: 'actions/menu.svg',
    more: 'actions/more.svg',
    // Sistema y sesion
    user: 'system/user.svg',
    users: 'system/users.svg',
    admin: 'system/user-admin.svg',
    lock: 'system/lock.svg',
    unlock: 'system/unlock.svg',
    logout: 'system/logout.svg',
    power: 'system/power.svg',
    sleep: 'system/sleep.svg',
    restart: 'actions/restart.svg',
    switchUser: 'start/switch-user.svg',
    wifi: 'system/wifi.svg',
    battery: 'devices/battery.svg',
    notification: 'system/notification.svg',
    taskbar: 'system/taskbar.svg',
    clipboard: 'system/copy.svg',
    run: 'system/run.svg',
    server: 'devices/server.svg',
    memory: 'devices/server.svg',
    disk: 'devices/drive-hdd.svg',
    // Ventana
    window: 'system/window.svg',
    file: 'files/file.svg',
  };

  const FILE_TYPES = {
    png: 'file-image', jpg: 'file-image', jpeg: 'file-image', gif: 'file-image',
    webp: 'file-image', svg: 'file-image', bmp: 'file-image', ico: 'file-image',
    tif: 'file-image', tiff: 'file-image', raw: 'file-image',
    mp3: 'file-audio', wav: 'file-audio', ogg: 'file-audio', flac: 'file-audio',
    m4a: 'file-audio', aac: 'file-audio', wma: 'file-audio', opus: 'file-audio',
    mp4: 'file-video', mkv: 'file-video', webm: 'file-video', avi: 'file-video',
    mov: 'file-video', wmv: 'file-video', flv: 'file-video', m4v: 'file-video',
    zip: 'file-archive', tar: 'file-archive', gz: 'file-archive', tgz: 'file-archive',
    bz2: 'file-archive', xz: 'file-archive', '7z': 'file-archive', rar: 'file-archive',
    pdf: 'file-pdf', doc: 'file-doc', docx: 'file-doc', odt: 'file-doc', rtf: 'file-rtf',
    txt: 'file-text', text: 'file-text', log: 'file-log', csv: 'file-csv',
    md: 'file-markdown', markdown: 'file-markdown',
    html: 'file-html', htm: 'file-html', css: 'file-css', js: 'file-js', mjs: 'file-js',
    ts: 'file-ts', json: 'file-json', xml: 'file-xml', yaml: 'file-yaml', yml: 'file-yaml',
    py: 'file-python', sh: 'file-shell', bash: 'file-shell', zsh: 'file-shell',
    sql: 'file-sql', db: 'file-database', sqlite: 'file-database',
    php: 'file-php', c: 'file-code', h: 'file-code', cpp: 'file-code', rs: 'file-code',
    go: 'file-code', java: 'file-code', rb: 'file-code', ini: 'file-config',
    conf: 'file-config', cfg: 'file-config', env: 'file-config',
    iso: 'file-iso', exe: 'file-exe', dll: 'file-dll', apk: 'file-apk',
    bat: 'file-batch', cmd: 'file-batch', ps1: 'file-batch',
    ttf: 'file-font', otf: 'file-font', woff: 'file-font',
    pem: 'file-certificate', crt: 'file-certificate', key: 'file-key',
    epub: 'file-ebook', mobi: 'file-ebook', xls: 'file-sheet', xlsx: 'file-sheet',
    ods: 'file-sheet', ppt: 'file-slides', pptx: 'file-slides', odp: 'file-slides',
    m3u: 'file-playlist', m3u8: 'file-playlist', srt: 'file-subtitle', vtt: 'file-subtitle',
  };

  window.MKS_ICON_MAP = MAP;
  window.MKS_FILE_ICONS = FILE_TYPES;

  /** Ruta publica de un icono logico. */
  window.mksIcon = function (name, fallback) {
    const entry = MAP[name] || fallback || 'actions/info.svg';
    return '/icons/aero-glass/' + entry;
  };

  /** Ruta publica del icono de un archivo segun su extension. */
  window.mksFileIcon = function (filename, isDirectory) {
    if (isDirectory) return window.mksIcon('folder');
    const parts = String(filename || '').toLowerCase().split('.');
    const extension = parts.length > 1 ? parts.pop() : '';
    const key = FILE_TYPES[extension];
    return key ? '/icons/aero-glass/files/' + key + '.svg' : '/icons/aero-glass/files/file.svg';
  };
})();
