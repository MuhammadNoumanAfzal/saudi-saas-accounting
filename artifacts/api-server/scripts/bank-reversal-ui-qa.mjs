import puppeteer from 'puppeteer';
import {mkdir} from 'node:fs/promises';

// Exercise the actual component with synthetic responses; never post business data.
const browser=await puppeteer.launch({headless:true});
const errors=[];let reversals=0,reversed=false;
try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
 const source=await(await fetch('http://localhost:5176/src/components/accounting/bank-statement-workspace.tsx')).text();
 const query=source.match(/"([^"]+@tanstack_react-query[^\"]+)"/)?.[1];
 if(!query)throw new Error('React Query module not found');
 const html=`<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
 import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(t)=>t;window.__vite_plugin_react_preamble_installed__=true;
 import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${query}';import '/src/index.css';
 const {BankStatementWorkspace}=await import('/src/components/accounting/bank-statement-workspace.tsx');
 ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement('main',{style:{padding:'16px'}},React.createElement(BankStatementWorkspace,{organizationId:'qa-org',bankAccountId:'qa-bank',branchId:'qa-branch',canEdit:true,onChanged:()=>{}}))));
 </script></body></html>`;
 await page.setRequestInterception(true);
 page.on('request',r=>{
  const path=new URL(r.url()).pathname;
  if(path==='/__reversal-qa')return void r.respond({status:200,contentType:'text/html',body:html});
  if(path.includes('/api/organizations/')){
   const headers={'Access-Control-Allow-Origin':'http://localhost:5176','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type, Authorization, X-Branch-Id','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
   if(r.method()==='OPTIONS')return void r.respond({status:204,headers});
   let body={items:[],total:0};
   if(path.endsWith('/transactions'))body={items:[{id:'qa-item',date:'2026-10-03',amount:'-10.25',description:'Bank fee',reference:'FEE-001',status:reversed?'UNMATCHED':'ADJUSTED',adjustmentJournalId:reversed?null:'original-journal',lastReversalId:reversed?'reversal-record':null}],total:1};
   if(path.endsWith('/reverse')){const payload=JSON.parse(r.postData());if(payload.reason!=='Incorrect bank fee'||payload.originalJournalId!=='original-journal')throw new Error('Wrong reversal payload');reversals++;reversed=true;body={reversalId:'reversal-record'};}
   if(path.endsWith('/events'))body={items:[{action:'REVERSAL',actorId:'qa-actor',createdAt:'2026-10-03',journalEntryId:'original-journal',details:{originalJournalId:'original-journal',reversalJournalId:'opposite-journal',reason:'Incorrect bank fee',date:'2026-10-03'}}],total:1};
   return void r.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
  }
  void r.continue();
 });
 await page.setViewport({width:1366,height:900});await page.goto('http://localhost:5176/__reversal-qa',{waitUntil:'networkidle0'});
 await page.waitForSelector('[title="Reverse bank adjustment"]');await page.click('[title="Reverse bank adjustment"]');
 await page.waitForSelector('textarea');
 if(!await page.$eval('form button[type=submit]',e=>e.disabled))throw new Error('Missing reason did not disable reversal');
 await page.type('textarea','Incorrect bank fee');
 await mkdir('output/bank-reversal-qa',{recursive:true});
 await page.screenshot({path:'output/bank-reversal-qa/desktop.png'});
 await page.setViewport({width:390,height:844});await page.screenshot({path:'output/bank-reversal-qa/mobile.png'});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 await page.click('form button[type=submit]');await page.waitForSelector('.swal2-confirm');await page.click('.swal2-confirm');
 await page.waitForFunction(()=>!document.querySelector('textarea'));
 await page.click('[title="View matching audit history"]');
 await page.waitForFunction(()=>document.body.innerText.includes('opposite-journal'));
 console.log(JSON.stringify({errors,overflow,reversals,timeline:true}));
 if(errors.length||overflow||reversals!==1)throw new Error('Reversal UI QA failed');
}finally{await browser.close();}
