import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { mkdir } from 'node:fs/promises';
const origin = 'http://127.0.0.1:5176';
const source = await (await fetch(origin + '/src/components/workspace-entry.tsx')).text();
const queryPath = source.match(/"([^"]+@tanstack_react-query[^"]+)"/)?.[1];
assert.ok(queryPath);
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${queryPath}';import '/src/index.css';
const {OrganizationProfile}=await import('/src/pages/settings/organization-profile.tsx');
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement('main',{style:{padding:'16px'}},React.createElement(OrganizationProfile))));
</script></body></html>`;
const browser = await puppeteer.launch({ headless: true });
const results = [];
try {
  await mkdir('output/org-settings-qa', { recursive: true });
  for (const width of [1366, 393]) {
    const page = await browser.newPage(), errors = [], writes = [];
    let org = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', legalNameEnglish: 'QA Company', currency: 'SAR',
      fiscalYearStart: '01-01', defaultLanguage: 'en', invoiceLanguage: 'bilingual', numberFormat: 'western', timezone: 'Asia/Riyadh' };
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewport({ width, height: 852 });
    await page.setRequestInterception(true);
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path === '/__org-settings-qa') return void request.respond({ status: 200, contentType: 'text/html', body: html });
      if (path.startsWith('/api/')) {
        const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,PATCH,OPTIONS' };
        if (request.method() === 'OPTIONS') return void request.respond({ status: 204, headers });
        if (request.method() === 'PATCH') { const input = JSON.parse(request.postData()); writes.push(input); org = { ...org, ...input }; }
        const body = path === '/api/me'
          ? { user: { id: 'qa', email: 'qa@example.test' }, preferences: { currentOrganizationId: org.id }, organizations: [{ organization: org, role: 'owner', status: 'ACTIVE' }] }
          : org;
        return void request.respond({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(body) });
      }
      void request.continue();
    });
    await page.goto(origin + '/__org-settings-qa', { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => [...document.querySelectorAll('input')].some(e => e.value === 'QA Company'));
    const selects = await page.$$('select');
    assert.equal(selects.length, 6);
    for (const index of [0, 2, 3, 5]) assert.equal(await selects[index].evaluate(e => e.disabled), true);
    assert.equal(await selects[1].evaluate(e => e.options.length), 12);
    const vat = await page.$('input[inputmode="numeric"][maxlength="15"]');
    await vat.type('123');
    await page.evaluate(() => [...document.querySelectorAll('button')].find(e => e.textContent.includes('Save Changes')).click());
    await page.waitForSelector('[aria-invalid="true"]');
    assert.equal(writes.length, 0);
    await vat.focus();
    await page.keyboard.down('Control');
    await page.keyboard.press('A');
    await page.keyboard.up('Control');
    await vat.press('Backspace');
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 32;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#008060'; ctx.fillRect(0,0,32,32);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const transfer = new DataTransfer(); transfer.items.add(new File([blob], 'logo.png', {type:'image/png'}));
      const input = document.querySelector('input[type=file]'); input.files = transfer.files;
      input.dispatchEvent(new Event('change', {bubbles:true}));
    });
    await page.waitForFunction(() => document.querySelector('img[alt="Organization logo"]') || document.querySelector('[role="alert"]'));
    assert.ok(await page.$('img[alt="Organization logo"]'), await page.evaluate(() => document.body.innerText));
    await selects[1].select('10-01');
    await selects[4].select('ar');
    await page.evaluate(() => [...document.querySelectorAll('button')].find(e => e.textContent.includes('Save Changes')).click());
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(e => e.textContent.includes('Saved')) || document.querySelector('[aria-invalid="true"]'));
    assert.equal(writes.length, 1, await page.evaluate(() => document.body.innerText));
    assert.equal(writes.length, 1);
    assert.equal(writes[0].fiscalYearStart, '10-01');
    assert.equal(writes[0].defaultLanguage, 'ar');
    assert.equal(writes[0].currency, 'SAR');
    assert.ok(writes[0].logoUrl.startsWith('data:image/png;base64,'));
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForFunction(() => document.querySelectorAll('select')[1]?.value === '10-01');
    await page.waitForSelector('img[alt="Organization logo"]');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: `output/org-settings-qa/settings-${width}.png`, fullPage: true });
    results.push({ width, supportedChoices: true, saveReload: true, logoPersists:true, invalidSaveBlocked:true, overflow: false });
    await page.close();
  }
  console.log(JSON.stringify({ results, realDataModified: false }));
} finally {
  await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 5000))]);
  if (browser.process()?.exitCode === null) browser.process().kill();
}
