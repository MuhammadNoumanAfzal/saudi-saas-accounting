import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { mkdir, readFile } from 'node:fs/promises';

const origin = 'http://127.0.0.1:5176';
const browser = await puppeteer.launch({ headless: true });
const results = [];
try {
  await mkdir('output/org-profile-qa', { recursive: true });
  for (const width of [1366, 393]) {
    for (const filled of [false, true]) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.setViewport({ width, height: 852 });
      await page.setRequestInterception(true);
      const props = filled
        ? { legalName: 'Saved Test Company', vatNumber: '310123456700003', city: 'Jeddah', currency: 'SAR' }
        : { legalName: '', vatNumber: '', city: '', currency: '' };
      const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import '/src/index.css';
const {OrgKpiCards}=await import('/src/components/settings/org-kpi-cards.tsx');
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement('main',{style:{padding:'16px'}},React.createElement(OrgKpiCards,${JSON.stringify(props)})));
</script></body></html>`;
      page.on('request', request => {
        if (new URL(request.url()).pathname === '/__org-profile-qa') {
          void request.respond({ status: 200, contentType: 'text/html', body: html });
        } else void request.continue();
      });
      await page.goto(origin + '/__org-profile-qa', { waitUntil: 'networkidle0' });
      await page.waitForFunction(() => document.body.innerText.toLowerCase().includes('fiscal currency'));
      const text = await page.evaluate(() => document.body.innerText);
      assert.doesNotMatch(text, /300000000000003|Riyadh, KSA|Nouran Tech LLC|Verified|SOCPA|GAAP|Active Status/);
      if (filled) {
        for (const value of Object.values(props)) assert.ok(text.includes(value));
        assert.ok(!text.includes('Not provided'));
      } else assert.equal(text.split('Not provided').length - 1, 4);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.deepEqual(errors, []);
      await page.screenshot({ path: `output/org-profile-qa/${filled ? 'saved' : 'empty'}-${width}.png`, fullPage: true });
      results.push({ width, filled, passed: true });
      await page.close();
    }
  }
  const profile = await readFile('../saudi-accounting/src/pages/settings/organization-profile.tsx', 'utf8');
  assert.ok(!profile.includes('ZATCA Phase 2 Verified'));
  assert.ok(!profile.includes('Nouran Tech LLC'));
  assert.ok(!profile.includes('Organization profile saved locally.'));
  console.log(JSON.stringify({ results, savedDataUnchanged: true }));
} finally {
  await browser.close();
}
