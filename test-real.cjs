const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const failedRequests = [];
  page.on('response', r => { if (r.status() >= 400 && r.url().includes('/api/')) failedRequests.push(`${r.status()} ${r.url()}`); });
  const result = { checks: {}, errors, failedRequests };
  const text = async sel => (await page.locator(sel).textContent().catch(() => '')) || '';
  const waitReal = async () => page.waitForFunction(() => document.querySelector('#explorerStatus')?.textContent.includes('Servidor real'));
  const clickText = async (selector, value) => {
    const el = page.locator(selector).filter({ hasText: value }).first();
    await el.click();
  };
  try {
    await page.goto('http://129.153.217.162:8765/', { waitUntil: 'networkidle' });
    await page.locator('#welcome [data-open="files"]').click();
    const win = page.locator('#win-files');
    await win.waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelector('#explorerStatus')?.textContent.includes('Servidor real'));
    result.checks.rootReal = await text('#explorerFiles');
    await page.screenshot({ path: 'mks-real-root.png' });

    await page.locator('[data-explore-path="Escritorio/Pruebas MKS"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerPath')?.textContent === 'Escritorio/Pruebas MKS');
    await waitReal();
    result.checks.folderReal = await text('#explorerFiles');

    await page.locator('[data-explore-path="Escritorio/Pruebas MKS/Subcarpeta"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerPath')?.textContent === 'Escritorio/Pruebas MKS/Subcarpeta');
    await waitReal();
    result.checks.nestedReal = await text('#explorerFiles');

    await page.locator('[data-explorer="up"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerPath')?.textContent === 'Escritorio/Pruebas MKS');
    result.checks.upWorks = true;

    await page.locator('[data-explorer="back"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerPath')?.textContent === 'Escritorio/Pruebas MKS/Subcarpeta');
    result.checks.backWorks = true;
    await page.locator('[data-explorer="back"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerPath')?.textContent === 'Escritorio/Pruebas MKS');
    await page.locator('[data-explorer="forward"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerPath')?.textContent === 'Escritorio/Pruebas MKS/Subcarpeta');
    result.checks.forwardWorks = true;
    await page.locator('[data-explorer="back"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerPath')?.textContent === 'Escritorio/Pruebas MKS');

    await page.locator('#explorerSearch').fill('Léa');
    await page.waitForFunction(() => document.querySelector('#explorerFiles')?.textContent.includes('Léame.txt'));
    result.checks.searchMatch = await text('#explorerFiles');
    await page.locator('#explorerSearch').fill('no-existe-xyz');
    await page.waitForFunction(() => document.querySelector('#explorerFiles')?.textContent.includes('No hay coincidencias'));
    result.checks.searchEmpty = await text('#explorerFiles');
    await page.locator('#explorerSearch').fill('');
    await page.waitForFunction(() => {
      const text = document.querySelector('#explorerFiles')?.textContent || '';
      return text.includes('Léame.txt') && text.includes('Subcarpeta');
    });
    await page.screenshot({ path: 'mks-real-folder.png' });

    await page.locator('[data-folder="Descargas"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerPath')?.textContent === 'Descargas');
    await waitReal();
    result.checks.downloadsReal = await text('#explorerFiles');

    await page.locator('[data-folder="Disco local"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerStatus')?.textContent.includes('Almacenamiento real'));
    result.checks.diskReal = await text('#explorerFiles');
    await page.screenshot({ path: 'mks-real-disk.png' });

    await page.locator('[data-folder="Red"]').click();
    result.checks.networkHonest = await text('#explorerFiles');

    await page.locator('#startBtn').click();
    await page.locator('#startmenu [data-open="monitor"]').click();
    await page.waitForFunction(() => document.querySelector('#monitorTotal')?.textContent !== '—');
    result.checks.monitor = {
      total: await text('#monitorTotal'), available: await text('#monitorAvailable'),
      used: await text('#monitorUsed'), percent: await text('#monitorPercent'), status: await text('#monitorStatus'),
    };
    await page.screenshot({ path: 'mks-real-monitor.png' });

    await page.locator('.shortcut[data-open="system"]').click();
    await page.waitForFunction(() => document.querySelector('#systemApi')?.textContent === 'Activa');
    result.checks.system = {
      memory: await text('#systemMemory'), disk: await text('#systemDisk'),
      api: await text('#systemApi'), status: await text('#systemStatus'),
    };
    await page.screenshot({ path: 'mks-real-system.png' });

    await page.locator('#startBtn').click();
    await page.screenshot({ path: 'mks-real-startmenu.png' });
  } catch (e) {
    result.fatal = String(e);
    await page.screenshot({ path: 'mks-real-error.png' }).catch(() => {});
  } finally {
    console.log(JSON.stringify(result, null, 2));
    await browser.close();
  }
})();
