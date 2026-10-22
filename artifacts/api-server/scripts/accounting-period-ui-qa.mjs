import puppeteer from 'puppeteer';
import {mkdir} from 'node:fs/promises';
const origin='http://127.0.0.1:5176',org='20000000-0000-4000-8000-000000000001',id='20000000-0000-4000-8000-000000000002';
const browser=await puppeteer.launch({headless:true}),errors=[];
try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true);
 const source=await(await fetch(origin+'/src/pages/accounting-periods.tsx')).text();
 const module=source.match(/"([^"]+@tanstack_react-query[^"]+)"/)?.[1];if(!module)throw Error('Query module missing');
 const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
 import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
 import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${module}';import '/src/index.css';
 const {AccountingPeriodsWorkspace}=await import('/src/pages/accounting-periods.tsx');ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement(AccountingPeriodsWorkspace,{org:'${org}',branch:'',role:'owner',allowAll:true})));
 </script></body></html>`;
 let period={id,name:'October Financial Close',start_date:'2026-10-01',end_date:'2026-10-31',branch_id:null,status:'REVIEWED',version:2};
 let actions=0;
 page.on('request',r=>{
  const url=new URL(r.url()),headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Idempotency-Key','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
  if(url.pathname==='/__period-qa')return void r.respond({status:200,contentType:'text/html',body:html});
  if(url.pathname.includes('/accounting/periods')){
   if(r.method()==='OPTIONS')return void r.respond({status:204,headers});
   let body;
   if(r.method()==='POST'){const payload=JSON.parse(r.postData());if(!payload.acknowledgeWarnings||payload.reason.length<5||!r.headers()['idempotency-key'])throw Error('Invalid close request');actions++;period={...period,status:'CLOSED',version:3};body=period;}
   else if(url.pathname.endsWith(id))body={period,checklist:{unreconciled:[{currency:'SAR',count:2,balance:'1250.00'}],failedZatca:1,uncertainZatca:1,failedRecurring:0,draftJournals:2,legacyJournals:0},history:{items:[{id:'event',action:'REVIEW',actor_id:org,actor_role:'accountant',reason:'Reviewed date definition and scope',version:2,created_at:'2026-10-04T08:00:00Z'}],total:1}};
   else body={items:[period],total:1};
   return void r.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
  }
  void r.continue();
 });
 await mkdir('output/period-qa',{recursive:true});
 for(const width of [1366,390]){
  period={...period,status:'REVIEWED',version:2};await page.setViewport({width,height:900});await page.goto(origin+'/__period-qa',{waitUntil:'networkidle0'});
  await page.waitForFunction(()=>document.body.innerText.includes('October Financial Close'));
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Review').click());
  await page.waitForFunction(()=>document.body.innerText.includes('Close Checklist'));
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Page overflow '+width);
  await page.screenshot({path:'output/period-qa/period-'+width+'.png',fullPage:true});
  if(!await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Close period')).disabled))throw Error('Close missing validation');
  await page.type('textarea','Owner reviewed outstanding items');await page.click('input[type=checkbox]');
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Close period')).click());
  await page.waitForFunction(()=>document.body.innerText.includes('Reopen period'));
 }
 if(errors.length)throw Error(errors.join('; '));
 console.log(JSON.stringify({desktopMobile:true,overflow:false,validatedCloseActions:actions,syntheticData:true,errors}));
}finally{await browser.close();}
