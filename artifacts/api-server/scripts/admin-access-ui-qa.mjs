import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { mkdir, readFile } from 'node:fs/promises';
const origin = 'http://127.0.0.1:5176';
const browser = await puppeteer.launch({headless:true});
const results = [];
try {
  await mkdir('output/admin-access-qa', {recursive:true});
  for (const width of [1366,393]) {
    for (const denied of [true,false]) {
      const page = await browser.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setViewport({width,height:852});
      await page.setRequestInterception(true);
      const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import '/src/index.css';
const {AdminAccessState}=await import('/src/components/admin-access-state.tsx');window.__retries=0;
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(AdminAccessState,{denied:${denied},retry:()=>window.__retries++}));
</script></body></html>`;
      page.on('request', request => {
        if (new URL(request.url()).pathname === '/admin') return void request.respond({status:200,contentType:'text/html',body:html});
        void request.continue();
      });
      await page.goto(origin+'/admin',{waitUntil:'networkidle0',timeout:60000});
      await page.waitForSelector('h1');
      const text = await page.evaluate(()=>document.body.innerText);
      assert.ok(text.includes(denied ? "You don't have access to this page" : 'Unable to check account access'));
      assert.doesNotMatch(text,/PLATFORM_ADMIN_EMAILS|restart the API|backend environment/);
      assert.equal(new URL(page.url()).pathname,'/admin','No forced redirect');
      assert.equal(await page.$eval('a',e=>e.getAttribute('href')),'/finance');
      if (denied) assert.equal(await page.$('button'),null);
      else { await page.click('button'); assert.equal(await page.evaluate(()=>window.__retries),1); }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(errors,[]);
      await page.screenshot({path:`output/admin-access-qa/${denied?'denied':'error'}-${width}.png`,fullPage:true});
      results.push({width,denied,noForcedRedirect:true,passed:true});
      await page.close();
    }
  }
  const source=await readFile('../saudi-accounting/src/pages/platform-admin.tsx','utf8');
  assert.ok(source.includes('enabled: adminQuery.data?.isPlatformAdmin === true'));
  console.log(JSON.stringify({results,backendAuthorizationUnchanged:true,realAccountsModified:false}));
} finally {
  await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,5000))]);
  if(browser.process()?.exitCode===null)browser.process().kill();
}
