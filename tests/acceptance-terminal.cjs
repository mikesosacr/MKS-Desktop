const { chromium } = require('../node_modules/playwright-core');
const fs = require('fs');

(async () => {
  if (!process.env.MKS_TEST_PASSWORD) throw new Error('Falta MKS_TEST_PASSWORD');
  const browser = await chromium.launch({ executablePath: process.env.MKS_BROWSER_PATH || 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const result = { checks: {}, sockets: [], pageErrors: [] };
  const closePromises = new WeakMap();
  page.on('pageerror', e => result.pageErrors.push(String(e)));
  page.on('websocket', ws => {
    const item = { url: ws.url(), closed: false };
    result.sockets.push(item);
    closePromises.set(item, new Promise(resolve => ws.on('close', () => { item.closed = true; resolve(); })));
  });
  const check = (key, pass, detail) => { result.checks[key] = { pass: !!pass, detail }; };
  const waitSocketClosed = async (item, timeout = 8000) => {
    if (item.closed) return true;
    let timer;
    try {
      await Promise.race([closePromises.get(item), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Timeout cerrando WebSocket')), timeout); })]);
    } finally { clearTimeout(timer); }
    return item.closed;
  };
  const waitConnected = async () => {
    await page.waitForFunction(() => document.querySelector('#mksXtermStatus')?.textContent.toLowerCase().includes('conectada'), null, { timeout: 15000 });
    await page.locator('#win-terminal .xterm').waitFor({ state: 'visible' });
  };
  try {
    await page.goto((process.env.MKS_BASE_URL||'https://129.153.217.162')+'/', { waitUntil: 'networkidle', timeout: 45000 });
    await page.locator('#mkAvatar').click();
    await page.locator('#mkPassword').fill(process.env.MKS_TEST_PASSWORD);
    await page.locator('#mkLoginForm button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector('#mkLock')?.hidden === true);
    if (await page.locator('#welcome').isVisible().catch(() => false)) await page.locator('#welcome [data-action="close"]').click();

    for (let cycle = 1; cycle <= 3; cycle++) {
      const before = result.sockets.length;
      await page.evaluate(() => openApp('terminal'));
      await waitConnected();
      check('connected_cycle_' + cycle, result.sockets.length === before + 1 && result.sockets.filter(x => !x.closed).length === 1);
      if (cycle === 1) {
        await page.locator('#win-terminal .xterm').click();
        await page.keyboard.type("printf 'MKS_LIFECYCLE_OK\\n'");
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelector('#win-terminal .xterm-rows')?.textContent.includes('MKS_LIFECYCLE_OK'));
        check('input_output_after_fix', true);
      }
      const socket = result.sockets[result.sockets.length - 1];
      await page.locator('#win-terminal [data-action="close"]').click();
      await page.waitForFunction(() => !document.querySelector('#win-terminal'));
      await waitSocketClosed(socket);
      check('socket_released_cycle_' + cycle, socket.closed);
    }

    await page.evaluate(() => openApp('terminal'));
    await waitConnected();
    const logoutSocket = result.sockets[result.sockets.length - 1];
    const logoutStatus = await page.evaluate(async () => (await fetch('/auth/logout', {method:'POST', cache:'no-store'})).status);
    check('logout_revocation_request', logoutStatus === 200, logoutStatus);
    await waitSocketClosed(logoutSocket, 15000);
    await page.waitForFunction(() => !document.querySelector('#win-terminal'), null, { timeout: 15000 });
    check('logout_closes_shell_and_window', logoutSocket.closed && await page.locator('#win-terminal').count() === 0);
    const session = await page.evaluate(async () => (await (await fetch('/auth/session', {cache:'no-store'})).json()).authenticated);
    check('session_is_revoked', session === false, session);
    check('no_orphan_client_sockets', result.sockets.every(x => x.closed), result.sockets.map(x => ({url:x.url,closed:x.closed})));
  } catch (e) {
    result.fatal = String(e);
    await page.screenshot({ path: 'terminal-lifecycle-error.png', fullPage: true }).catch(() => {});
  } finally {
    result.pass = !result.fatal && Object.values(result.checks).every(x => x.pass) && result.pageErrors.length === 0;
    fs.writeFileSync('block03-terminal-result.json', JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
    await browser.close();
  }
})();
