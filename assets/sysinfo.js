/* MKS_SYSTEM_APPS_V1
 * Ventanas funcionales de Equipo, Monitor del sistema, Red y Volumen.
 * Todos los valores proceden de /api/system/* reales del VPS.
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

  function formatBytes(kilobytes) {
    const bytes = Number(kilobytes) * 1024;
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
    return (value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)) + ' ' + units[unit];
  }

  async function api(url) {
    const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
    const data = await response.json().catch(() => ({ error: 'Respuesta inválida del servidor' }));
    if (!response.ok) throw new Error(data.error || ('HTTP ' + response.status));
    return data;
  }

  function toast(message, type) {
    if (window.mksAeroToast) window.mksAeroToast(message, type || 'success');
  }

  function setStatus(selector, text, isError) {
    const element = $(selector);
    if (!element) return;
    element.textContent = text;
    element.classList.toggle('mks-error', !!isError);
  }

  /* ------------------------------ Equipo ------------------------------ */

  async function loadSystem(root) {
    if (!root) return;
    setStatus('#mksSysStatus', 'Consultando datos reales del servidor…');
    try {
      const [info, filesystems] = await Promise.all([
        api('/api/system/info'),
        api('/api/system/filesystems'),
      ]);
      const memory = info.memory || {};
      const disks = (filesystems.disks || []).filter((disk) => disk.mount === '/' || disk.mount.startsWith('/home'));
      const set = (id, value) => {
        const element = $(id, root);
        if (element) element.textContent = value;
      };
      set('#mksSysOs', info.os || 'Linux');
      set('#mksSysKernel', info.kernel || '—');
      set('#mksSysArch', info.architecture || '—');
      set('#mksSysHost', info.hostname || '—');
      set('#mksSysCpu', info.cpu_model || 'CPU');
      set('#mksSysCores', info.cpu_cores + (info.cpu_cores === 1 ? ' núcleo lógico' : ' núcleos lógicos'));
      set('#mksSysUptime', info.uptime_text || '—');
      set('#mksSysMemory', formatBytes(memory.total_kb));
      set('#mksSysMemoryFree', formatBytes(memory.available_kb));
      set('#mksSysLoad', (info.load_average || []).map((value) => Number(value).toFixed(2)).join(' · '));
      set('#mksSysDisk', disks.length ? disks.map((disk) => disk.mount + ' ' + disk.use_percent).join(' · ') : '—');
      set('#mksSysApi', 'Activa');
      setStatus('#mksSysStatus', 'Datos reales del VPS · actualizados ' + new Date().toLocaleTimeString('es-CR'));
    } catch (error) {
      setStatus('#mksSysStatus', 'No se pudieron consultar los datos: ' + error.message, true);
    }
  }

  /* ----------------------------- Monitor ------------------------------ */

  async function loadMonitor(root) {
    if (!root) return;
    setStatus('#mksMonStatus', 'Midiendo el rendimiento real…');
    try {
      const [performance, processes, network] = await Promise.all([
        api('/api/system/performance'),
        api('/api/system/processes'),
        api('/api/system/network'),
      ]);
      const cpu = performance.cpu || {};
      const memory = performance.memory || {};
      const set = (id, value) => {
        const element = $(id, root);
        if (element) element.textContent = value;
      };
      set('#mksMonCpu', Number(cpu.usage_percent || 0).toFixed(1) + '%');
      set('#mksMonCpuModel', cpu.model || 'CPU del servidor');
      set('#mksMonCores', cpu.cores + ' núcleos');
      set('#mksMonLoad', (performance.load_average || []).map((value) => Number(value).toFixed(2)).join(' · '));
      set('#mksMonMemTotal', formatBytes(memory.total_kb));
      set('#mksMonMemUsed', formatBytes(memory.used_kb));
      set('#mksMonMemFree', formatBytes(memory.available_kb));
      set('#mksMonMemPercent', (memory.use_percent || 0) + '%');
      set('#mksMonUptime', Math.floor((performance.uptime_seconds || 0) / 86400) + ' d ' +
        Math.floor(((performance.uptime_seconds || 0) % 86400) / 3600) + ' h');

      const cpuMeter = $('#mksMonCpuMeter', root);
      if (cpuMeter) cpuMeter.style.width = Math.min(100, Number(cpu.usage_percent || 0)) + '%';
      const memMeter = $('#mksMonMemMeter', root);
      if (memMeter) memMeter.style.width = Math.min(100, Number(memory.use_percent || 0)) + '%';

      const processRows = (processes.processes || []).slice(0, 12).map((item) => (
        '<tr><td>' + item.pid + '</td><td>' + escapeHtml(item.command) + '</td>' +
        '<td>' + escapeHtml((item.cmdline || item.command).slice(0, 70)) + '</td>' +
        '<td>' + formatBytes(item.rss_kb) + '</td><td>' + item.threads + '</td></tr>'
      )).join('');
      const processTable = $('#mksMonProcesses', root);
      if (processTable) processTable.innerHTML = processRows || '<tr><td colspan="5">Sin procesos visibles.</td></tr>';

      const active = (network.interfaces || []).filter((item) => item.up);
      const netBox = $('#mksMonNetwork', root);
      if (netBox) netBox.innerHTML = active.length ? active.map((item) => (
        '<div class="mks-mon-row"><span>' + escapeHtml(item.name) + '</span>' +
        '<span>↓ ' + formatBytes(item.rx_bytes) + '</span>' +
        '<span>↑ ' + formatBytes(item.tx_bytes) + '</span></div>'
      )).join('') : '<div class="mks-mon-row">Sin tráfico en las interfaces.</div>';

      setStatus('#mksMonStatus', 'Rendimiento real · muestra de ' + (cpu.sampled_ms || 0) + ' ms · ' +
        new Date().toLocaleTimeString('es-CR'));
    } catch (error) {
      setStatus('#mksMonStatus', 'No se pudo medir el rendimiento: ' + error.message, true);
    }
  }

  /* -------------------------------- Red -------------------------------- */

  async function loadNetwork(root) {
    if (!root) return;
    setStatus('#mksNetStatus', 'Consultando interfaces de red…');
    try {
      const data = await api('/api/system/network');
      const interfaces = data.interfaces || [];
      const addresses = data.addresses || [];
      const rows = interfaces.map((item) => {
        const address = addresses.filter((entry) => entry.interface === item.name && entry.address !== '127.0.0.1');
        return '<div class="mks-net-card' + (item.up ? ' active' : '') + '">' +
          '<div class="mks-net-head"><img src="/icons/mks-aero/network.svg" alt="">' +
          '<strong>' + escapeHtml(item.name) + '</strong>' +
          '<span class="mks-net-state">' + (item.up ? 'Activa' : 'Sin tráfico') + '</span></div>' +
          '<div class="mks-net-rows">' +
          '<div><span>Dirección IPv4</span><b>' + escapeHtml(address.map((entry) => entry.address + '/' + entry.prefix).join(', ') || '—') + '</b></div>' +
          '<div><span>Recibido</span><b>' + formatBytes(item.rx_bytes) + ' (' + item.rx_packets + ' paquetes)</b></div>' +
          '<div><span>Enviado</span><b>' + formatBytes(item.tx_bytes) + ' (' + item.tx_packets + ' paquetes)</b></div>' +
          '</div></div>';
      }).join('');
      const list = $('#mksNetList', root);
      if (list) list.innerHTML = rows || '<div class="mks-fs-empty">No se detectaron interfaces de red.</div>';
      const summary = $('#mksNetSummary', root);
      if (summary) {
        summary.innerHTML =
          '<div><span>Nombre del equipo</span><b>' + escapeHtml(data.hostname || '—') + '</b></div>' +
          '<div><span>Puerta de enlace</span><b>' + escapeHtml(data.default_gateway || 'No configurada') + '</b></div>' +
          '<div><span>Direcciones asignadas</span><b>' + addresses.filter((entry) => entry.address !== '127.0.0.1').length + '</b></div>';
      }
      setStatus('#mksNetStatus', 'Red real del servidor · ' + interfaces.length + ' interfaces · ' +
        new Date().toLocaleTimeString('es-CR'));
    } catch (error) {
      setStatus('#mksNetStatus', 'No se pudo consultar la red: ' + error.message, true);
    }
  }

  /* ------------------------------ Volumen ------------------------------ */

  async function loadAudio(root) {
    if (!root) return;
    setStatus('#mksVolStatus', 'Consultando el dispositivo de audio…');
    try {
      const data = await api('/api/system/audio');
      const available = !!data.available;
      const sinks = data.sinks || [];
      const mixer = data.mixer || {};
      const detail = $('#mksVolDetail', root);
      if (detail) {
        if (available) {
          detail.innerHTML =
            '<div class="mks-vol-state ok"><strong>Audio disponible</strong>' +
            '<span>' + escapeHtml((data.server && data.server.name) || 'Servidor de audio activo') + '</span></div>' +
            (sinks.length ? '<div class="mks-vol-rows">' + sinks.map((sink) => (
              '<div><span>Salida</span><b>' + escapeHtml(sink.name) + '</b></div>'
            )).join('') + '</div>' : '') +
            (mixer.master_percent !== undefined && mixer.master_percent !== null ? (
              '<div class="mks-vol-rows"><div><span>Volumen maestro</span><b>' + mixer.master_percent + '%</b></div>' +
              '<div><span>Estado</span><b>' + (mixer.muted ? 'Silenciado' : 'Activo') + '</b></div></div>'
            ) : '');
        } else {
          detail.innerHTML =
            '<div class="mks-vol-state"><strong>Sin dispositivo de audio</strong>' +
            '<span>' + escapeHtml(data.detail || 'Este servidor no expone salida de audio.') + '</span></div>' +
            '<p class="mks-vol-note">Es el estado real del VPS: Ubuntu Server en una máquina virtual no incluye hardware de audio. ' +
            'La terminal y el explorador siguen disponibles para cualquier trabajo administrativo.</p>';
        }
      }
      const badge = $('#mksVolBadge', root);
      if (badge) {
        badge.textContent = available ? 'Audio disponible' : 'Sin audio';
        badge.classList.toggle('ok', available);
      }
      setStatus('#mksVolStatus', available
        ? 'Estado real del audio del servidor · ' + new Date().toLocaleTimeString('es-CR')
        : 'El servidor no tiene dispositivo de audio (estado real verificado)');
    } catch (error) {
      setStatus('#mksVolStatus', 'No se pudo consultar el audio: ' + error.message, true);
    }
  }

  /* ------------------------------ Enlaces ------------------------------ */

  function bind(root, loader) {
    if (!root || root.dataset.mksSysBound === '1') return;
    root.dataset.mksSysBound = '1';
    root.addEventListener('click', (event) => {
      const refresh = event.target.closest('[data-sys-refresh]');
      if (refresh) { loader(root); return; }
    });
  }

  window.mksSystemApps = {
    system: { open: loadSystem },
    monitor: { open: loadMonitor },
    network: { open: loadNetwork },
    audio: { open: loadAudio },
    refreshAll: function () {
      const system = document.getElementById('win-system');
      const monitor = document.getElementById('win-monitor');
      const network = document.getElementById('win-network');
      const audio = document.getElementById('win-audio');
      if (system) loadSystem(system);
      if (monitor) loadMonitor(monitor);
      if (network) loadNetwork(network);
      if (audio) loadAudio(audio);
    },
    bind: bind,
  };
})();
