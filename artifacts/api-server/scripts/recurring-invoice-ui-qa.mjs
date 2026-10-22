import puppeteer from 'puppeteer';
import {mkdir} from 'node:fs/promises';
const browser=await puppeteer.launch({headless:true});const errors=[],payloads=[],historyPages=[];let state='ACTIVE';
try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
 const source=await(await fetch('http://localhost:5176/src/pages/recurring-invoices.tsx')).text();
 const query=source.match(/"([^"]+@tanstack_react-query[^\"]+)"/)?.[1];if(!query)throw new Error('React Query module not found');
 const html=`<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
 import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(t)=>t;window.__vite_plugin_react_preamble_installed__=true;
 import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${query}';import '/src/index.css';
 const {RecurringWorkspace}=await import('/src/pages/recurring-invoices.tsx');
 ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement(RecurringWorkspace,{org:'qa-org',branch:'qa-branch',canEdit:true})));
 </script></body></html>`;
 await page.setRequestInterception(true);
 page.on('request',r=>{
  const url=new URL(r.url()),path=url.pathname;
  if(path==='/__recurring-qa')return void r.respond({status:200,contentType:'text/html',body:html});
  if(path.includes('/api/organizations/')){
   const headers={'Access-Control-Allow-Origin':'http://localhost:5176','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type, Authorization, X-Branch-Id','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
   if(r.method()==='OPTIONS')return void r.respond({status:204,headers});
   let body={items:[],total:0};
   if(path.endsWith('/recurring-invoices')&&r.method()==='POST'){payloads.push(JSON.parse(r.postData()));body={id:'qa-schedule'};}
   else if(path.endsWith('/recurring-invoices'))body={items:[{id:'qa-schedule',title:'Monthly accounting service',frequency:'MONTHLY',startDate:'2026-10-31',endDate:null,nextRun:'2026-10-31',status:state,customerName:'Riyadh customer',currency:'SAR',totalAmount:'575.00'}],total:1};
   else if(path.endsWith('/templates'))body={items:[{id:'qa-invoice',invoiceNumber:'INV-QA-001',customerName:'Riyadh customer',currency:'SAR',totalAmount:'575.00'}],total:1};
   else if(path.endsWith('/state')){const p=JSON.parse(r.postData());state=p.action==='pause'?'PAUSED':p.action==='resume'?'ACTIVE':'CANCELLED';body={status:state};}
   else if(path.endsWith('/history')){historyPages.push(url.searchParams.get('page'));body={items:[{id:'qa-run',scheduledDate:'2026-10-31',status:'SUCCEEDED',attempts:1,executedAt:'2026-10-30T21:00:00Z',invoiceId:'qa-draft',invoiceNumber:'INV-QA-002'}],total:60,template:{currency:'SAR',items:[]}};}
   return void r.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
  }void r.continue();
 });
 const clickText=async text=>{const handles=await page.$$('button');for(const h of handles)if(await h.evaluate((e,t)=>e.textContent.trim()===t,text)){await h.click();return;}throw new Error('Button not found: '+text);};
 await page.setViewport({width:1366,height:900});await page.goto('http://localhost:5176/__recurring-qa',{waitUntil:'networkidle0'});
 await clickText('New Schedule');await page.waitForSelector('input[maxlength="150"]');await page.type('input[maxlength="150"]','Monthly contract');
 await page.waitForFunction(()=>[...document.querySelectorAll('select')].some(s=>[...s.options].some(o=>o.value==='qa-invoice')));
 const template=await page.$('select[required]');await template.select('qa-invoice');
 await mkdir('output/recurring-invoice-qa',{recursive:true});await page.screenshot({path:'output/recurring-invoice-qa/desktop.png',fullPage:true});
 await page.setViewport({width:390,height:844});await page.screenshot({path:'output/recurring-invoice-qa/mobile.png',fullPage:true});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 await clickText('Create Schedule');await page.waitForFunction(()=>!document.querySelector('input[maxlength="150"]'));
 await page.click('[title="Pause schedule"]');await page.waitForSelector('[title="Resume schedule"]');await page.click('[title="Resume schedule"]');await page.waitForSelector('[title="Pause schedule"]');
 await page.click('[title="Execution history"]');await page.waitForFunction(()=>document.body.innerText.includes('INV-QA-002'));
 await page.click('[role="dialog"] [title="Next page"]');await page.waitForFunction(()=>document.body.innerText.includes('Page 2 of 3'));
 console.log(JSON.stringify({errors,overflow,created:payloads.length,historyPages,pauseResume:true}));
 if(errors.length||overflow||payloads.length!==1||!payloads[0].creationKey||payloads[0].autoSubmitZatca||payloads[0].autoEmail||!historyPages.includes('2'))throw new Error('Recurring UI QA failed');
}catch(e){console.error(e);process.exitCode=1;}finally{await browser.close();}
