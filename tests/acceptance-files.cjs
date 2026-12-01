const { chromium } = require('../node_modules/playwright-core');
const fs = require('fs');

(async () => {
  if (!process.env.MKS_TEST_PASSWORD) throw new Error('Falta MKS_TEST_PASSWORD');
  const browser = await chromium.launch({ executablePath: process.env.MKS_BROWSER_PATH || 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  const name = 'MKS-UI-' + Date.now();
  const renamed = name + '-REN';
  const result = { checks: {}, pageErrors: [], nativeDialogs: [], httpErrors: [] };
  page.on('pageerror', e => result.pageErrors.push(String(e)));
  page.on('dialog', async d => { result.nativeDialogs.push(d.type()); await d.dismiss(); });
  page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/api/trash')) result.httpErrors.push(`${r.status()} ${r.url()}`); });
  const check = (key, pass, detail) => { result.checks[key] = { pass: !!pass, detail }; };
  const fileItem = value => page.locator('#explorerFiles .fileitem[data-file-name="' + value + '"]');
  const accept = () => page.locator('#mksAeroDialog [data-mks-dialog-accept]').click();
  const cancel = () => page.locator('#mksAeroDialog [data-mks-dialog-cancel]').click();
  const cleanup = async () => {
    if (page.isClosed()) return;
    try {
      result.cleanup = await page.evaluate(async ({ name, renamed }) => {
        const wanted = new Set(['Documentos/' + name, 'Documentos/' + renamed]);
        for (const path of wanted) {
          await fetch('/api/files/action', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({action:'trash',path}) }).catch(() => {});
        }
        const response = await fetch('/api/trash', { cache: 'no-store' });
        const data = await response.json();
        const own = (data.items || []).filter(x => wanted.has(x.original_path));
        const statuses = [];
        for (const item of own) {
          const r = await fetch('/api/trash/delete', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({id:item.id}) });
          statuses.push(r.status);
        }
        return { ownArtifactsFound: own.length, deleteStatuses: statuses };
      }, { name, renamed });
    } catch (e) { result.cleanupError = String(e); }
  };
  try {
    await page.goto((process.env.MKS_BASE_URL||'https://129.153.217.162')+'/', { waitUntil: 'networkidle', timeout: 45000 });
    await page.locator('#mkAvatar').click();
    await page.locator('#mkPassword').fill(process.env.MKS_TEST_PASSWORD);
    await page.locator('#mkLoginForm button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector('#mkLock')?.hidden === true);
    const contracts = await page.evaluate(() => [typeof mksAeroAsk, typeof mksAeroInput, typeof mksAeroToast]);
    check('aero_contracts_defined', contracts.every(x => x === 'function'), contracts);
    if (await page.locator('#welcome').isVisible().catch(() => false)) await page.locator('#welcome [data-action="close"]').click();
    await page.locator('.shortcut[data-open="files"]').click();
    await page.locator('[data-folder="Documentos"]').click();
    await page.waitForFunction(() => document.querySelector('#explorerPath')?.textContent === 'Documentos' && document.querySelector('#explorerStatus')?.textContent.includes('Servidor real'));

    await page.locator('[data-explorer="new-folder"]').click();
    await page.locator('#mksAeroDialog .mks-dialog-input').waitFor({ state: 'visible' });
    check('custom_input_dialog_opens', true);
    await page.keyboard.press('Escape');
    check('escape_cancels_input', await page.locator('#mksAeroDialog').count() === 0);

    await page.locator('[data-explorer="new-folder"]').click();
    await page.locator('#mksAeroDialog .mks-dialog-input').fill(name);
    await page.screenshot({ path: 'aero-input-dialog.png', fullPage: true });
    await page.locator('#mksAeroDialog .mks-dialog-input').press('Enter');
    await fileItem(name).waitFor({ state: 'visible', timeout: 15000 });
    check('create_folder_from_ui', await fileItem(name).count() === 1, name);
    check('success_toast', (await page.locator('#mksAeroToast').textContent()).includes('creada'));

    await fileItem(name).click();
    check('selection_visible', await fileItem(name).evaluate(el => el.classList.contains('mks-file-selected')));
    await page.locator('[data-explorer="rename"]').click();
    await page.locator('#mksAeroDialog .mks-dialog-input').fill(renamed);
    await accept();
    await fileItem(renamed).waitFor({ state: 'visible', timeout: 15000 });
    check('rename_from_ui', await fileItem(renamed).count() === 1 && await fileItem(name).count() === 0);

    await fileItem(renamed).click();
    await page.locator('[data-explorer="delete"]').click();
    await page.locator('#mksAeroDialog').waitFor({ state: 'visible' });
    await cancel();
    check('delete_cancel_preserves_item', await fileItem(renamed).count() === 1);
    await page.locator('[data-explorer="delete"]').click();
    await accept();
    await fileItem(renamed).waitFor({ state: 'detached', timeout: 15000 });
    check('move_to_trash_from_ui', await fileItem(renamed).count() === 0);

    await page.evaluate(() => openApp('trash'));
    let row = page.locator('#trashItems .trash-row').filter({ hasText: renamed });
    await row.waitFor({ state: 'visible', timeout: 15000 });
    check('trash_shows_own_item', await row.count() === 1);
    await row.locator('[data-trash-restore]').click();
    await accept();
    await page.waitForFunction(value => !document.querySelector('#trashItems')?.textContent.includes(value), renamed, { timeout: 15000 });
    check('restore_from_trash_ui', true);
    await page.locator('.taskapp[data-win="win-files"]').click();
    await page.locator('[data-folder="Documentos"]').click();
    await fileItem(renamed).waitFor({ state: 'visible', timeout: 15000 });
    check('restored_item_present_in_explorer', await fileItem(renamed).count() === 1);

    await fileItem(renamed).click();
    await page.locator('[data-explorer="delete"]').click();
    await accept();
    await fileItem(renamed).waitFor({ state: 'detached', timeout: 15000 });
    row = page.locator('#trashItems .trash-row').filter({ hasText: renamed });
    await row.waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('.taskapp[data-win="win-trash"]').click();
    await row.locator('[data-trash-delete]').click();
    await cancel();
    check('permanent_delete_requires_confirmation', await row.count() === 1);
    await row.locator('[data-trash-delete]').click();
    await accept();
    await page.waitForFunction(value => !document.querySelector('#trashItems')?.textContent.includes(value), renamed, { timeout: 15000 });
    check('permanent_delete_from_ui', true);
    const finalState = await page.evaluate(async ({ name, renamed }) => {
      const files = await (await fetch('/api/files?path=' + encodeURIComponent('Documentos'), {cache:'no-store'})).json();
      const trash = await (await fetch('/api/trash', {cache:'no-store'})).json();
      const names = new Set([name, renamed]);
      return { files: files.files.filter(x => names.has(x.name)).length, trash: trash.items.filter(x => names.has(x.name)).length };
    }, { name, renamed });
    check('server_state_confirms_cleanup_cycle', finalState.files === 0 && finalState.trash === 0, finalState);
    await page.screenshot({ path: 'aero-file-cycle-verified.png', fullPage: true });
  } catch (e) {
    result.fatal = String(e);
    await page.screenshot({ path: 'aero-file-cycle-error.png', fullPage: true }).catch(() => {});
  } finally {
    await cleanup();
    result.pass = !result.fatal && !result.cleanupError && Object.values(result.checks).every(x => x.pass) && result.pageErrors.length === 0 && result.nativeDialogs.length === 0;
    fs.writeFileSync('block02-e2e-result.json', JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
    await browser.close();
  }
})();
