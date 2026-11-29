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
  const result = { checks: {}, errors };
  try {
    await page.goto('http://129.153.217.162:8765/', { waitUntil: 'networkidle', timeout: 30000 });
    await page.screenshot({ path: 'mks-before-welcome.png' });
    await page.locator('#welcome [data-open="files"]').click();
    const win = page.locator('#win-files');
    await win.waitFor({ state: 'visible' });
    result.checks.controls = await win.locator('.wcontrols button').evaluateAll(btns => btns.map(b => ({
      action: b.dataset.action,
      visible: !!(b.offsetWidth && b.offsetHeight),
      box: b.getBoundingClientRect().toJSON(),
      pointerEvents: getComputedStyle(b).pointerEvents,
    })));
    await page.screenshot({ path: 'mks-before-explorer.png' });

    await win.locator('[data-action="min"]').click();
    result.checks.minHides = await win.evaluate(el => el.classList.contains('hidden'));
    const task = page.locator('.taskapp[data-win="win-files"]');
    result.checks.taskButtonAfterMin = await task.count();
    await task.click();
    result.checks.taskRestores = !(await win.evaluate(el => el.classList.contains('hidden')));

    const before = await win.evaluate(el => ({ left: el.style.left, top: el.style.top, width: el.style.width, height: el.style.height }));
    await win.locator('[data-action="max"]').click();
    result.checks.maximizes = await win.evaluate(el => el.classList.contains('maximized'));
    await page.screenshot({ path: 'mks-before-maximized.png' });
    await win.locator('[data-action="max"]').click();
    result.checks.restores = !(await win.evaluate(el => el.classList.contains('maximized')));
    result.checks.geometryBefore = before;
    result.checks.geometryAfter = await win.evaluate(el => ({ left: el.style.left, top: el.style.top, width: el.style.width, height: el.style.height }));

    await win.locator('[data-action="close"]').click();
    result.checks.closeRemovesWindow = (await page.locator('#win-files').count()) === 0;
    result.checks.closeRemovesTask = (await page.locator('.taskapp[data-win="win-files"]').count()) === 0;

    await page.locator('.shortcut[data-open="files"]').click();
    await page.locator('#win-files').waitFor({ state: 'visible' });
    await page.screenshot({ path: 'mks-current-explorer.png' });
    await page.locator('#startBtn').click();
    await page.screenshot({ path: 'mks-current-startmenu.png' });
  } catch (e) {
    result.fatal = String(e);
    await page.screenshot({ path: 'mks-test-error.png' }).catch(() => {});
  } finally {
    console.log(JSON.stringify(result, null, 2));
    await browser.close();
  }
})();
