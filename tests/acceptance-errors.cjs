const { chromium } = require('../node_modules/playwright-core');
const fs = require('fs');

(async()=>{
 if(!process.env.MKS_TEST_PASSWORD)throw new Error('Falta MKS_TEST_PASSWORD');
 const browser=await chromium.launch({executablePath:process.env.MKS_BROWSER_PATH||'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 const result={checks:{},pageErrors:[],httpErrors:[]};
 const check=(key,pass,detail)=>{result.checks[key]={pass:!!pass,detail}};
 page.on('pageerror',e=>result.pageErrors.push(String(e)));
 page.on('response',r=>{if(r.status()>=400)result.httpErrors.push(r.status()+' '+r.url())});
 const accept=()=>page.locator('#mksAeroDialog [data-mks-dialog-accept]').click();
 try{
  await page.goto((process.env.MKS_BASE_URL||'https://129.153.217.162')+'/',{waitUntil:'networkidle',timeout:45000});
  await page.locator('#mkAvatar').click();await page.locator('#mkPassword').fill(process.env.MKS_TEST_PASSWORD);await page.locator('#mkLoginForm button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector('#mkLock')?.hidden===true);
  if(await page.locator('#welcome').isVisible().catch(()=>false))await page.locator('#welcome [data-action="close"]').click();
  await page.locator('.shortcut[data-open="files"]').click();
  await page.locator('[data-folder="Documentos"]').click();
  await page.waitForFunction(()=>document.querySelector('#explorerStatus')?.textContent.includes('Servidor real'));

  await page.locator('[data-explorer="new-folder"]').click();
  await page.locator('#mksAeroDialog .mks-dialog-input').fill('../escape-intento');
  await accept();
  await page.waitForFunction(()=>document.querySelector('#mksAeroToast')?.textContent.includes('No se pudo crear la carpeta'),null,{timeout:10000});
  check('server_validation_error_is_shown',true,await page.locator('#mksAeroToast').textContent());
  check('button_reenabled_after_error',await page.locator('[data-explorer="new-folder"]').isEnabled());
  const escaped=await page.evaluate(async()=>{
   const files=await (await fetch('/api/files?path='+encodeURIComponent('Documentos'),{cache:'no-store'})).json();
   const root=await (await fetch('/api/files?path='+encodeURIComponent('.'),{cache:'no-store'})).json();
   return {inDocuments:files.files.filter(f=>f.name.includes('escape-intento')).length,rootStatus:Array.isArray(root.files)};
  });
  check('no_artifact_created_outside_scope',escaped.inDocuments===0,escaped);

  const dupName='MKS-ERR-DUP-'+Date.now();
  await page.evaluate(()=>document.getElementById('mksAeroToast')?.remove());
  await page.locator('[data-explorer="new-folder"]').click();
  await page.locator('#mksAeroDialog .mks-dialog-input').fill(dupName);
  await accept();
  await page.waitForFunction(name=>document.querySelector('#explorerFiles')?.textContent.includes(name),dupName,{timeout:10000});
  check('first_create_succeeds',true,dupName);
  await page.evaluate(()=>document.getElementById('mksAeroToast')?.remove());
  await page.locator('[data-explorer="new-folder"]').click();
  await page.locator('#mksAeroDialog .mks-dialog-input').fill(dupName);
  await accept();
  await page.waitForFunction(()=>document.querySelector('#mksAeroToast')?.textContent.includes('Ya existe un elemento'),null,{timeout:10000});
  check('duplicate_name_error_shown',true,await page.locator('#mksAeroToast').textContent());
  check('only_one_duplicate_created',await page.evaluate(async name=>{
   const files=await (await fetch('/api/files?path='+encodeURIComponent('Documentos'),{cache:'no-store'})).json();
   return files.files.filter(f=>f.name===name).length;
  },dupName)===1);
  await page.evaluate(async name=>{
   const path='Documentos/'+name;
   await fetch('/api/files/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'trash',path})}).catch(()=>{});
   const data=await (await fetch('/api/trash',{cache:'no-store'})).json();
   for(const item of (data.items||[]).filter(x=>x.original_path===path))await fetch('/api/trash/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.id})});
  },dupName);

  await page.route('**/api/files/action',route=>route.abort('failed'));
  await page.evaluate(()=>document.getElementById('mksAeroToast')?.remove());
  await page.locator('[data-explorer="new-folder"]').click();
  await page.locator('#mksAeroDialog .mks-dialog-input').fill('MKS-ERROR-NET');
  await accept();
  await page.waitForFunction(()=>document.querySelector('#mksAeroToast')?.textContent.includes('No se pudo crear la carpeta'),null,{timeout:10000});
  check('network_error_is_shown',true,await page.locator('#mksAeroToast').textContent());
  check('button_reenabled_after_network_error',await page.locator('[data-explorer="new-folder"]').isEnabled());
  await page.unroute('**/api/files/action');
  await page.screenshot({path:'explorer-error-states.png',fullPage:true});
 }catch(e){result.fatal=String(e);await page.screenshot({path:'explorer-error-states-error.png',fullPage:true}).catch(()=>{})}
 finally{result.pass=!result.fatal&&Object.values(result.checks).every(x=>x.pass)&&result.pageErrors.length===0;fs.writeFileSync('explorer-error-states-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));await browser.close()}
})();
