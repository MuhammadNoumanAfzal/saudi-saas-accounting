import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { mkdir } from 'node:fs/promises';

const origin = 'http://127.0.0.1:5176';
const source = await (await fetch(origin + '/src/components/workspace-entry.tsx')).text();
const queryPath = source.match(/"([^"]+@tanstack_react-query[^"]+)"/)?.[1];
assert.ok(queryPath, 'React Query module must be available');
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${queryPath}';import '/src/index.css';
const {WorkspaceEntry}=await import('/src/components/workspace-entry.tsx');
window.__workspaceRetries=0;
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement(WorkspaceEntry,{userId:'synthetic-admin-test',retryWorkspace:()=>window.__workspaceRetries++})));
</script></body></html>`;
const browser = await puppeteer.launch({ headless: true });
const results = [];
try {
  await mkdir('output/admin-entry-qa', { recursive: true });
  for (const width of [1366, 393]) {
    for (const scenario of ['admin', 'denied', 'failure']) {
      const page = await browser.newPage();
      const errors = [];
      let requests = 0;
      page.on('pageerror', error => errors.push(error.message));
      await page.setViewport({ width, height: 852 });
      await page.setRequestInterception(true);
      page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (path === '/__admin-entry-qa') {
          void request.respond({ status: 200, contentType: 'text/html', body: html });
        } else if (path === '/api/platform-admin/me') {
          if (request.method() === 'OPTIONS') {
            void request.respond({ status: 204, headers: { 'Access-Control-Allow-Origin': origin } });
            return;
          }
          requests++;
          const status = scenario === 'admin' ? 200 : scenario === 'denied' ? 403 : 503;
          void request.respond({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': origin },
            body: JSON.stringify(status === 200 ? { isPlatformAdmin: true, user: { email: 'synthetic@example.test', displayName: 'Synthetic' } } : { error: 'Test access failure' }) });
        } else void request.continue();
      });
      await page.goto(origin + '/__admin-entry-qa', { waitUntil: 'networkidle0' });
      if (scenario === 'admin') {
        await page.waitForFunction(() => location.pathname === '/admin');
      } else {
        const expected = scenario === 'denied' ? 'No active workspace' : 'Account access check failed';
        await page.waitForFunction(text => document.body.innerText.includes(text), {}, expected);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await page.screenshot({ path: `output/admin-entry-qa/${scenario}-${width}.png`, fullPage: true });
        await page.click('button');
        await page.waitForFunction(() => window.__workspaceRetries === 1);
        await page.waitForNetworkIdle();
        assert.equal(requests, 2, 'Retry must make one additional admin check');
      }
      assert.equal(requests, scenario === 'admin' ? 1 : 2);
      assert.deepEqual(errors, []);
      results.push({ width, scenario, passed: true });
      await page.close();
    }
  }
  console.log(JSON.stringify({ results, realAccountsModified: false }));
} finally {
  await browser.close();
}
