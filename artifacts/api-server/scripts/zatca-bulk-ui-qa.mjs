import puppeteer from 'puppeteer';
import {mkdir} from 'node:fs/promises';
const browser=await puppeteer.launch({headless:true}),errors=[],payloads=[];
try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>void d.accept());
 const source=await(await fetch('http://localhost:5176/src/pages/settings/zatca-bulk.tsx')).text();
 const query=source.match(/"([^"]+@tanstack_react-query[^"]+)"/)?.[1];if(!query)throw new Error('React Query module not found.');
 const html=`<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
 import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(t)=>t;window.__vite_plugin_react_preamble_installed__=true;
 import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${query}';import '/src/index.css';
 const {ZatcaBulkWorkspace}=await import('/src/pages/settings/zatca-bulk.tsx');
 ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement(ZatcaBulkWorkspace,{org:'qa-org',branch:'qa-branch',role:'owner'})));
 </script></body></html>`;
 await page.setRequestInterception(true);
 page.on('request',r=>{
  const url=new URL(r.url()),path=url.pathname;
  if(path==='/__zatca-bulk-qa')return void r.respond({status:200,contentType:'text/html',body:html});
  if(path.includes('/api/organizations/')){
   const headers={'Access-Control-Allow-Origin':'http://localhost:5176','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type, Authorization, X-Branch-Id','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
   if(r.method()==='OPTIONS')return void r.respond({status:204,headers});
   let body={items:[],total:0};
   if(path.endsWith('/candidates'))body={items:[{id:'qa-invoice',invoiceNumber:'INV-QA-001',customerName:'Riyadh accounting customer',totalAmount:'575.00',currency:'SAR'}],total:1};
   else if(path.endsWith('/jobs')&&r.method()==='POST'){payloads.push(JSON.parse(r.postData()));body={id:'qa-job'};}
   else if(path.endsWith('/jobs'))body={items:[{id:'qa-job',createdAt:'2026-10-03T12:00:00Z',mode:'BULK',counts:{ACCEPTED:1,UNCERTAIN:1}}],total:1};
   else if(path.endsWith('/jobs/qa-job'))body={items:[{id:'qa-item',invoiceId:'qa-invoice',invoiceNumber:'INV-QA-001',state:'UNCERTAIN',attempts:1,error:'Gateway outcome requires review. Automatic resubmission is disabled.'}],total:1};
   else if(path.endsWith('/logs'))body={items:[{id:'qa-log',status:'UNCERTAIN',httpStatus:'504',submittedAt:'2026-10-03T12:00:00Z',error:'Response lost after dispatch.',response:{validationResults:{warningMessages:[{code:'QA-WARNING',message:'Review the exact original payload before recovery.'}]}}}],total:1};
   return void r.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
  }
  void r.continue();
 });
 await page.setViewport({width:1366,height:900});await page.goto('http://localhost:5176/__zatca-bulk-qa',{waitUntil:'networkidle0'});
 await page.waitForSelector('input[type=checkbox]');await page.click('input[type=checkbox]');
 const clickText=async text=>{const button=await page.evaluateHandle(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(t)),text);await button.asElement().click();};
 await clickText('Queue 1');await page.waitForFunction(()=>document.body.innerText.includes('Invoice Progress'));await page.waitForSelector('button[aria-label="Logs for INV-QA-001"]');
 await mkdir('output/zatca-bulk-qa',{recursive:true});await page.screenshot({path:'output/zatca-bulk-qa/desktop-jobs.png',fullPage:true});
 await page.click('button[aria-label="Logs for INV-QA-001"]');await page.waitForFunction(()=>document.body.innerText.includes('QA-WARNING'));
 const recovery=await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Authorize Recovery')?.disabled);if(!recovery)throw new Error('Recovery should require reason and acknowledgement.');
 await page.setViewport({width:390,height:844});await page.screenshot({path:'output/zatca-bulk-qa/mobile-logs.png',fullPage:true});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 if(payloads.length!==1||payloads[0].invoiceIds.length!==1||!payloads[0].creationKey||payloads[0].envMode!=='sandbox'||errors.length||overflow)throw new Error('Browser QA failed.');
 console.log(JSON.stringify({errors,overflow,selectionAndQueue:true,progressAndLogs:true,recoveryGuard:true}));
}finally{await browser.close();}
