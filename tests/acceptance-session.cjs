const { chromium } = require('../node_modules/playwright-core');
const fs = require('fs');

(async () => {
  if (!process.env.MKS_TEST_PASSWORD) throw new Error('Falta MKS_TEST_PASSWORD');
  const browser = await chromium.launch({ executablePath: process.env.MKS_BROWSER_PATH || 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  const result = { checks: {}, pageErrors: [], initialUnauthorized: [] };
  page.on('pageerror', e => result.pageErrors.push(String(e)));
  const check = (key, pass, detail) => { result.checks[key] = { pass: !!pass, detail }; };
  const login = async () => {
    if (!await page.locator('#mkPasswordWrap').evaluate(el => el.classList.contains('visible'))) await page.locator('#mkAvatar').click();
    await page.locator('#mkPassword').fill(process.env.MKS_TEST_PASSWORD);
    await page.locator('#mkLoginForm button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector('#mkLock')?.hidden === true, null, {timeout:15000});
  };
  const openPanel = async () => {
    await page.locator('#startBtn').click();
    await page.locator('#mksPowerArrow').click();
    await page.locator('[data-mks-power-action="session"]').click();
    await page.locator('#mkSessionModal').waitFor({state:'visible'});
  };
  try {
    const unauthorizedListener = r => { if (r.status() === 401) result.initialUnauthorized.push(r.url()); };
    page.on('response', unauthorizedListener);
    await page.goto((process.env.MKS_BASE_URL||'https://129.153.217.162')+'/', {waitUntil:'networkidle', timeout:45000});
    await page.waitForTimeout(300);
    check('no_anonymous_trash_request', result.initialUnauthorized.length === 0, result.initialUnauthorized);
    page.off('response', unauthorizedListener);
    await login();
    check('real_login', true);
    check('password_cleared_after_login', await page.locator('#mkPassword').inputValue() === '');
    check('background_enabled_after_login', await page.evaluate(() => !document.querySelector('#desktop').inert && !document.querySelector('.taskbar').inert && !document.querySelector('#startmenu').inert));
    if (await page.locator('#welcome').isVisible().catch(() => false)) await page.locator('#welcome [data-action="close"]').click();

    await openPanel();
    await page.locator('[data-mks-panel-action="lock"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#mkLock')?.hidden === false && document.querySelector('#mkSessionModal')?.hidden === true);
    check('panel_lock_works_with_enter', true);
    check('background_inert_while_locked', await page.evaluate(() => document.querySelector('#desktop').inert && document.querySelector('.taskbar').inert && document.querySelector('#startmenu').inert));
    await page.waitForFunction(() => document.activeElement.id === 'mkAvatar');
    const focused = [];
    for (let i=0;i<7;i++) {
      await page.keyboard.press('Tab');
      focused.push(await page.evaluate(() => ({id:document.activeElement.id, inside:!!document.activeElement.closest('#mkLock')})));
    }
    check('focus_stays_inside_lock', focused.every(x => x.inside), focused);
    await page.locator('#mkLockPower').focus();
    await page.keyboard.press('Enter');
    await page.locator('#mkSessionModal').waitFor({state:'visible'});
    check('lock_power_button_works_with_enter', !(await page.locator('#mkPasswordWrap').evaluate(el => el.classList.contains('visible'))));
    await page.keyboard.press('Escape');
    check('panel_escape_restores_trigger', await page.evaluate(() => document.querySelector('#mkSessionModal').hidden && document.activeElement.id === 'mkLockPower'));
    await page.screenshot({path:'session-lock-accessible.png',fullPage:true});
    await login();

    await openPanel();
    await page.locator('[data-mks-panel-action="logout"]').click();
    await page.waitForFunction(() => document.querySelector('#mkLock')?.hidden === false);
    const loggedOut = await page.evaluate(async () => (await (await fetch('/auth/session',{cache:'no-store'})).json()).authenticated);
    check('panel_logout_revokes_session', loggedOut === false, loggedOut);
    await login();

    await openPanel();
    await Promise.all([
      page.waitForNavigation({waitUntil:'networkidle',timeout:45000}),
      page.locator('[data-mks-panel-action="reload"]').click(),
    ]);
    check('panel_reload_preserves_valid_session', await page.locator('#mkLock').evaluate(el => el.hidden));
    if (await page.locator('#welcome').isVisible().catch(() => false)) await page.locator('#welcome [data-action="close"]').click();

    await page.route('**/auth/logout', route => route.abort('failed'));
    const failedLogout = await page.evaluate(() => window.mksSession.logout());
    check('logout_network_failure_is_reported', failedLogout === false && (await page.locator('#mkLockError').textContent()).includes('No se pudo contactar'), await page.locator('#mkLockError').textContent());
    await page.unroute('**/auth/logout');
    const stillAuthenticated = await page.evaluate(async () => (await (await fetch('/auth/session',{cache:'no-store'})).json()).authenticated);
    check('failed_logout_does_not_claim_revocation', stillAuthenticated === true, stillAuthenticated);
    await login();

    await page.evaluate(async () => {
      await fetch('/auth/logout',{method:'POST',cache:'no-store'});
      try { await fetchJson('/api/health'); } catch (_) {}
    });
    await page.waitForFunction(() => document.querySelector('#mkLock')?.hidden === false && document.querySelector('#mkPasswordWrap')?.classList.contains('visible'));
    check('401_returns_to_login', (await page.locator('#mkLockError').textContent()).includes('expiró'), await page.locator('#mkLockError').textContent());
    check('401_sets_background_inert', await page.evaluate(() => document.querySelector('#desktop').inert && document.querySelector('.taskbar').inert));
    await login();
    check('login_recovers_after_401', await page.locator('#mkLock').evaluate(el => el.hidden));
    await page.evaluate(() => window.mksSession.logout());
  } catch (e) {
    result.fatal = String(e);
    await page.screenshot({path:'session-block04-error.png',fullPage:true}).catch(() => {});
  } finally {
    result.pass = !result.fatal && Object.values(result.checks).every(x => x.pass) && result.pageErrors.length === 0;
    fs.writeFileSync('block04-session-result.json',JSON.stringify(result,null,2));
    console.log(JSON.stringify(result,null,2));
    await browser.close();
  }
})();
