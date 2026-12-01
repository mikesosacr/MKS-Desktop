const { chromium } = require('../node_modules/playwright-core');
const fs = require('fs');

(async () => {
  if (!process.env.MKS_TEST_PASSWORD) throw new Error('Falta MKS_TEST_PASSWORD');
  const browser = await chromium.launch({executablePath:process.env.MKS_BROWSER_PATH||'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const context = await browser.newContext({viewport:{width:1366,height:768}});
  const result = {checks:{},pageErrors:[]};
  const check=(key,pass,detail)=>{result.checks[key]={pass:!!pass,detail}};
  const watch = page => {
    page.on('pageerror',e=>result.pageErrors.push(String(e)));
    return page;
  };
  const login = async page => {
    await page.goto((process.env.MKS_BASE_URL||'https://129.153.217.162')+'/',{waitUntil:'networkidle',timeout:45000});
    if (await page.locator('#mkLock').evaluate(el=>el.hidden)) return;
    await page.locator('#mkAvatar').click();
    await page.locator('#mkPassword').fill(process.env.MKS_TEST_PASSWORD);
    await page.locator('#mkLoginForm button[type="submit"]').click();
    await page.waitForFunction(()=>document.querySelector('#mkLock')?.hidden===true);
  };
  try {
    const page=watch(await context.newPage());
    await login(page);
    const welcome=page.locator('#welcome'),task=page.locator('.taskapp[data-win="welcome"]');
    check('welcome_registered_with_taskbar',await welcome.isVisible()&&await task.count()===1);
    await welcome.locator('[data-action="min"]').click();
    check('welcome_minimizes',await welcome.evaluate(el=>el.classList.contains('hidden')));
    await task.click();
    check('welcome_taskbar_restores',await welcome.isVisible());
    await welcome.locator('[data-action="max"]').click();
    check('welcome_maximizes',await welcome.evaluate(el=>el.classList.contains('maximized')));
    await welcome.locator('[data-action="max"]').click();
    const bar=await welcome.locator('.titlebar').boundingBox();
    const before=await welcome.evaluate(el=>({left:el.offsetLeft,top:el.offsetTop}));
    await page.mouse.move(bar.x+150,bar.y+12);await page.mouse.down();await page.mouse.move(bar.x+220,bar.y+45,{steps:5});await page.mouse.up();
    const after=await welcome.evaluate(el=>({left:el.offsetLeft,top:el.offsetTop}));
    check('welcome_drag_works',before.left!==after.left||before.top!==after.top,{before,after});
    await page.screenshot({path:'welcome-integrated.png',fullPage:true});

    await welcome.locator('#welcomeNeverShow').uncheck();
    await welcome.locator('[data-action="close"]').click();
    check('unchecked_close_not_permanent',await page.evaluate(()=>localStorage.getItem('mksNeverShowWelcome')===null&&sessionStorage.getItem('mksWelcomeSeen')==='1'));
    await page.reload({waitUntil:'networkidle'});
    check('same_visit_stays_closed',await page.locator('#welcome').evaluate(el=>el.classList.contains('hidden'))&&await page.locator('.taskapp[data-win="welcome"]').count()===0);

    const page2=watch(await context.newPage());
    await login(page2);
    check('new_visit_shows_welcome_when_unchecked',await page2.locator('#welcome').isVisible());
    await page2.locator('#welcomeNeverShow').check();
    await page2.locator('#welcome [data-action="close"]').click();
    check('checked_close_saves_preference',await page2.evaluate(()=>localStorage.getItem('mksNeverShowWelcome')==='1'));

    const page3=watch(await context.newPage());
    await login(page3);
    check('new_visit_hides_welcome_when_checked',await page3.locator('#welcome').evaluate(el=>el.classList.contains('hidden')));
    await page3.locator('#desktop').click({button:'right',position:{x:500,y:520}});
    await page3.locator('#mksDesktopMenu').waitFor({state:'visible'});
    await page3.locator('#mksDesktopMenu button').filter({hasText:'Crear acceso directo'}).click();
    await page3.locator('#mksAeroDialog .mks-dialog-input').fill('6');
    await page3.locator('#mksAeroDialog [data-mks-dialog-accept]').click();
    await page3.locator('#mksAeroDialog .mks-dialog-input').fill('Monitor MKS teclado');
    await page3.locator('#mksAeroDialog [data-mks-dialog-accept]').click();
    const custom=page3.locator('.shortcut[data-mks-id^="custom-"]').filter({hasText:'Monitor MKS teclado'});
    await custom.waitFor({state:'visible'});
    await custom.focus();await page3.keyboard.press('Enter');
    await page3.locator('#win-monitor').waitFor({state:'visible'});
    check('custom_shortcut_enter_opens',true);
    await page3.locator('#win-monitor [data-action="close"]').click();
    await page3.reload({waitUntil:'networkidle'});
    const persisted=page3.locator('.shortcut[data-mks-id^="custom-"]').filter({hasText:'Monitor MKS teclado'});
    await persisted.focus();await page3.keyboard.press('Space');
    await page3.locator('#win-monitor').waitFor({state:'visible'});
    check('custom_shortcut_persists_and_space_opens',true);
    await page3.screenshot({path:'custom-shortcut-keyboard.png',fullPage:true});
  } catch(e) {
    result.fatal=String(e);
  } finally {
    result.pass=!result.fatal&&Object.values(result.checks).every(x=>x.pass)&&result.pageErrors.length===0;
    fs.writeFileSync('block05-welcome-result.json',JSON.stringify(result,null,2));
    console.log(JSON.stringify(result,null,2));
    await browser.close();
  }
})();
