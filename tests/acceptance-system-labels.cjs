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
 try{
  await page.goto((process.env.MKS_BASE_URL||'https://129.153.217.162')+'/',{waitUntil:'networkidle',timeout:45000});
  await page.locator('#mkAvatar').click();await page.locator('#mkPassword').fill(process.env.MKS_TEST_PASSWORD);await page.locator('#mkLoginForm button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector('#mkLock')?.hidden===true);
  if(await page.locator('#welcome').isVisible().catch(()=>false))await page.locator('#welcome [data-action="close"]').click();
  await page.evaluate(()=>openApp('system'));
  await page.waitForFunction(()=>document.querySelector('#systemApi')?.textContent==='Activa');
  check('system_data_real',true,{os:await page.locator('#systemOs').textContent(),memory:await page.locator('#systemMemory').textContent(),disk:await page.locator('#systemDisk').textContent(),api:await page.locator('#systemApi').textContent()});
  check('port_label_is_internal',(await page.locator('#systemWeb').evaluate(el=>el.parentElement.textContent)).includes('Puerto interno del puente web'));
  check('status_mentions_loopback_api',(await page.locator('#systemStatus').textContent()).includes('127.0.0.1:8766'));
  check('tray_are_labels_not_buttons',await page.evaluate(()=>[...document.querySelectorAll('.mks-tray-icon')].every(el=>el.tagName==='SPAN'&&el.getAttribute('role')==='img'&&el.getAttribute('aria-label'))));
  await page.screenshot({path:'system-labels-final.png',fullPage:true});
 }catch(e){result.fatal=String(e)}
 finally{result.pass=!result.fatal&&Object.values(result.checks).every(x=>x.pass)&&result.pageErrors.length===0&&result.httpErrors.length===0;fs.writeFileSync('system-labels-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));await browser.close()}
})();
