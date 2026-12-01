const { chromium } = require('../node_modules/playwright-core');
const fs = require('fs');

(async()=>{
 if(!process.env.MKS_TEST_PASSWORD)throw new Error('Falta MKS_TEST_PASSWORD');
 const browser=await chromium.launch({executablePath:process.env.MKS_BROWSER_PATH||'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 const result={checks:{},pageErrors:[],nativeDialogs:[]};
 const name='MKS-DRAG-'+Date.now();
 const check=(key,pass,detail)=>{result.checks[key]={pass:!!pass,detail}};
 const item=()=>page.locator('#explorerFiles .fileitem[data-file-name="'+name+'"]');
 const accept=()=>page.locator('#mksAeroDialog [data-mks-dialog-accept]').click();
 page.on('pageerror',e=>result.pageErrors.push(String(e)));
 page.on('dialog',async d=>{result.nativeDialogs.push(d.type());await d.dismiss()});
 const cleanup=async()=>{
  try{result.cleanup=await page.evaluate(async name=>{
   const path='Documentos/'+name;
   await fetch('/api/files/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'trash',path})}).catch(()=>{});
   const data=await (await fetch('/api/trash',{cache:'no-store'})).json();
   const own=(data.items||[]).filter(x=>x.original_path===path);
   for(const x of own)await fetch('/api/trash/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:x.id})});
   return {remaining:own.length};
  },name)}catch(e){result.cleanupError=String(e)};
 };
 try{
  await page.goto((process.env.MKS_BASE_URL||'https://129.153.217.162')+'/',{waitUntil:'networkidle',timeout:45000});
  await page.locator('#mkAvatar').click();await page.locator('#mkPassword').fill(process.env.MKS_TEST_PASSWORD);await page.locator('#mkLoginForm button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector('#mkLock')?.hidden===true);
  if(await page.locator('#welcome').isVisible().catch(()=>false))await page.locator('#welcome [data-action="close"]').click();
  await page.locator('.shortcut[data-open="files"]').click();
  await page.waitForFunction(()=>document.querySelector('#explorerStatus')?.textContent.includes('Servidor real'));

  await page.locator('[data-explorer="help"]').click();
  await page.locator('#mksAeroDialog').waitFor({state:'visible'});
  check('help_dialog_functional',await page.locator('#mksAeroDialog [data-mks-dialog-cancel]').isHidden()&&await page.locator('#mksAeroDialog [data-mks-dialog-accept]').textContent()==='Cerrar');
  await accept();

  await page.locator('[data-folder="Disco local"]').click();
  await page.waitForFunction(()=>document.querySelector('#explorerStatus')?.textContent.includes('Almacenamiento real'));
  check('disk_state_disables_file_actions',await page.evaluate(()=>document.querySelector('#explorerPath').textContent==='Disco local'&&document.querySelector('#explorerSearch').disabled&&document.querySelector('[data-explorer="new-folder"]').disabled));
  await page.locator('[data-folder="Red"]').click();
  check('network_state_honest_and_disabled',await page.evaluate(()=>document.querySelector('#explorerPath').textContent==='Red'&&document.querySelector('#explorerSearch').disabled&&document.querySelector('#explorerFiles').textContent.includes('No se ejecutan escaneos')));

  await page.route('**/api/system/disk',async route=>{await new Promise(r=>setTimeout(r,900));await route.continue()});
  await page.locator('[data-folder="Disco local"]').click();
  await page.locator('[data-folder="Documentos"]').click();
  await page.waitForFunction(()=>document.querySelector('#explorerPath')?.textContent==='Documentos'&&document.querySelector('#explorerStatus')?.textContent.includes('Servidor real'));
  await page.waitForTimeout(1100);
  check('late_disk_does_not_replace_folder',await page.evaluate(()=>document.querySelector('#explorerPath').textContent==='Documentos'&&document.querySelector('#explorerStatus').textContent.includes('Servidor real')));
  await page.unroute('**/api/system/disk');

  await page.route('**/api/files?path=Documentos',async route=>{await new Promise(r=>setTimeout(r,900));await route.continue()});
  await page.locator('[data-folder="Documentos"]').click();
  await page.locator('[data-folder="Disco local"]').click();
  await page.waitForFunction(()=>document.querySelector('#explorerStatus')?.textContent.includes('Almacenamiento real'));
  await page.waitForTimeout(1100);
  check('late_folder_does_not_replace_disk',await page.evaluate(()=>document.querySelector('#explorerPath').textContent==='Disco local'&&document.querySelector('#explorerStatus').textContent.includes('Almacenamiento real')));
  await page.unroute('**/api/files?path=Documentos');

  await page.locator('[data-folder="Documentos"]').click();
  await page.waitForFunction(()=>document.querySelector('#explorerStatus')?.textContent.includes('Servidor real'));
  check('folder_view_reenables_actions',await page.evaluate(()=>!document.querySelector('#explorerSearch').disabled&&!document.querySelector('[data-explorer="new-folder"]').disabled));
  await page.locator('[data-explorer="new-folder"]').click();await page.locator('#mksAeroDialog .mks-dialog-input').fill(name);await accept();
  await item().waitFor({state:'visible',timeout:15000});
  await item().click();
  check('folder_selection_not_zero_bytes',(await page.locator('#explorerStatus').textContent()).includes('Carpeta')&&!(await page.locator('#explorerStatus').textContent()).includes('0 B'));

  await item().dragTo(page.locator('.shortcut[data-open="trash"]'));
  await page.locator('#mksAeroDialog').waitFor({state:'visible',timeout:10000});
  check('drag_to_trash_requests_confirmation',(await page.locator('#mksAeroDialog').textContent()).includes(name));
  await accept();
  await item().waitFor({state:'detached',timeout:15000});
  check('drag_to_trash_completes_server_action',await item().count()===0);
  await page.evaluate(()=>openApp('trash'));
  const row=page.locator('#trashItems .trash-row').filter({hasText:name});
  await row.waitFor({state:'visible',timeout:15000});
  await row.locator('[data-trash-delete]').click();await accept();
  await page.waitForFunction(name=>!document.querySelector('#trashItems')?.textContent.includes(name),name,{timeout:15000});
  check('own_drag_artifact_permanently_cleaned',true);
  await page.screenshot({path:'explorer-races-drag-verified.png',fullPage:true});
 }catch(e){result.fatal=String(e);await page.screenshot({path:'explorer-block06-error.png',fullPage:true}).catch(()=>{})}
 finally{
  await cleanup();
  result.pass=!result.fatal&&!result.cleanupError&&Object.values(result.checks).every(x=>x.pass)&&result.pageErrors.length===0&&result.nativeDialogs.length===0;
  fs.writeFileSync('block06-explorer-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));await browser.close();
 }
})();
