const { chromium } = require('../node_modules/playwright-core');
const fs = require('fs');

(async()=>{
 if(!process.env.MKS_TEST_PASSWORD)throw new Error('Falta MKS_TEST_PASSWORD');
 const browser=await chromium.launch({executablePath:process.env.MKS_BROWSER_PATH||'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const viewports=[[1920,1080],[1366,768],[1280,720],[1024,768],[800,600]];
 const result={checks:{},viewports:{},pageErrors:[],httpErrors:[]};
 const check=(key,pass,detail)=>{result.checks[key]={pass:!!pass,detail}};
 try{
  for(const [width,height] of viewports){
   const context=await browser.newContext({viewport:{width,height}});
   const page=await context.newPage();
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   page.on('response',r=>{if(r.status()>=400)result.httpErrors.push(r.status()+' '+r.url())});
   const start=Date.now();
   await page.goto((process.env.MKS_BASE_URL||'https://129.153.217.162')+'/',{waitUntil:'networkidle',timeout:45000});
   const loadMs=Date.now()-start;
   await page.locator('#mkAvatar').click();await page.locator('#mkPassword').fill(process.env.MKS_TEST_PASSWORD);await page.locator('#mkLoginForm button[type="submit"]').click();
   await page.waitForFunction(()=>document.querySelector('#mkLock')?.hidden===true);
   if(await page.locator('#welcome').isVisible().catch(()=>false))await page.locator('#welcome [data-action="close"]').click();
   await page.locator('.shortcut[data-open="files"]').click();
   await page.waitForFunction(()=>document.querySelector('#explorerStatus')?.textContent.includes('Servidor real'));
   await page.locator('[data-folder="Documentos"]').click();
   await page.waitForFunction(()=>document.querySelector('#explorerStatus')?.textContent.includes('Servidor real'));
   const metrics=await page.evaluate(()=>{
    const win=document.querySelector('#win-files'),rect=win.getBoundingClientRect();
    const visibleControls=[...win.querySelectorAll('.wcontrols button')].filter(b=>b.getBoundingClientRect().width>0);
    return {
     document:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],
     viewport:[innerWidth,innerHeight],window:[Math.round(rect.left),Math.round(rect.top),Math.round(rect.width),Math.round(rect.height)],
     visibleControls:visibleControls.length,bodyOverflow:getComputedStyle(document.body).overflow,
     explorerSidebar:Math.round(document.querySelector('.explorer-side').getBoundingClientRect().width),
     navWidth:Math.round(document.querySelector('.explorer-nav').getBoundingClientRect().width),
    };
   });
   const noOverflow=metrics.document[0]<=metrics.viewport[0]&&metrics.document[1]<=metrics.viewport[1];
   const windowFits=metrics.window[0]>=0&&metrics.window[1]>=0&&metrics.window[0]+metrics.window[2]<=width+1&&metrics.window[1]+metrics.window[3]<=height-42+1;
   result.viewports[`${width}x${height}`]={metrics,loadMs,errors};
   check(`viewport_${width}x${height}`,noOverflow&&windowFits&&metrics.visibleControls===3&&errors.length===0,{noOverflow,windowFits,metrics,errors});
   await page.screenshot({path:`responsive-${width}x${height}.png`,fullPage:true});
   await context.close();
  }
 }catch(e){result.fatal=String(e)}
 finally{
  result.pass=!result.fatal&&Object.values(result.checks).every(x=>x.pass)&&result.pageErrors.length===0;
  fs.writeFileSync('acceptance-responsive-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));await browser.close();
 }
})();
