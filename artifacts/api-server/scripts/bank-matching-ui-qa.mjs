import puppeteer from 'puppeteer';
import {mkdir} from 'node:fs/promises';
const browser=await puppeteer.launch({headless:true}),errors=[];
const id=n=>`95000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
let posted=null,unmatched=false;
try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true);
 const source=await(await fetch('http://localhost:5176/src/components/accounting/bank-matching-groups.tsx')).text();
 const queryModule=source.match(/"([^"]+@tanstack_react-query[^\"]+)"/)?.[1];if(!queryModule)throw Error('Vite React Query import unavailable');
 const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
 import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
 import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${queryModule}';import '/src/index.css';
 const {BankMatchingGroups}=await import('/src/components/accounting/bank-matching-groups.tsx');
 ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement('main',{style:{padding:'16px',maxWidth:'1280px',margin:'auto'}},React.createElement(BankMatchingGroups,{organizationId:'${id(1)}',bankAccountId:'${id(2)}',branchId:'${id(3)}',canEdit:true,onChanged:()=>{}}))));
 </script></body></html>`;
 page.on('request',r=>{const u=new URL(r.url());if(u.pathname==='/__bank-matching-qa')return void r.respond({status:200,contentType:'text/html',body:html});
  if(u.pathname.includes('/api/organizations/')){
   const headers={'Access-Control-Allow-Origin':'http://localhost:5176','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type, X-Branch-Id, Authorization','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
   if(r.method()==='OPTIONS')return void r.respond({status:204,headers});
   let body={items:[],total:0};
   if(u.pathname.endsWith('/matching-items')){const side=u.searchParams.get('side');const rows=side==='statements'?[{id:id(20),amount:'40.00',remaining:'40.00',reference:'RECEIPT-A'},{id:id(21),amount:'60.00',remaining:'60.00',reference:'RECEIPT-B'}]:[{id:id(60),amount:'100.00',remaining:'100.00',reference:'PAYMENT-100'}];body={items:posted&&!unmatched?[]:rows.map(row=>({...row,date:'2026-10-04',description:'Reviewed customer settlement',allocated:'0.00'})),total:posted&&!unmatched?0:rows.length};}
   if(u.pathname.endsWith('/matching-groups')&&r.method()==='POST'){posted=JSON.parse(r.postData());body={id:id(90)};}
   else if(u.pathname.endsWith('/matching-groups'))body={items:posted?[{id:id(90),reason:posted.reason,actorId:'QA accountant',createdAt:'2026-10-04T12:00:00Z',reversedAt:unmatched?'2026-10-04T13:00:00Z':null,reversalReason:unmatched?'Reviewed group unmatch':null,feeJournalId:null,allocations:[...posted.statements.map(a=>({transactionId:a.id,lineId:null,amount:a.amount})),...posted.lines.map(a=>({lineId:a.id,transactionId:null,amount:a.amount}))]}]:[],total:posted?1:0};
   else if(u.pathname.endsWith('/unmatch')){unmatched=true;body={id:id(90)};}
   return void r.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
  }void r.continue();
 });
 await page.setViewport({width:1366,height:1000});await page.goto('http://localhost:5176/__bank-matching-qa',{waitUntil:'networkidle0'});
 for(const label of ['RECEIPT-A','RECEIPT-B','PAYMENT-100'])await page.click(`input[aria-label="Select ${label}"]`);
 await page.type('input[maxlength="1000"]','Reviewed group confirmation');
 const click=async text=>{const buttons=await page.$$('button');for(const button of buttons)if((await button.evaluate(e=>e.textContent.trim()))===text){await button.click();return;}throw Error('Button not found: '+text);};
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Confirm reviewed match'&&!b.disabled));
 await mkdir('output/bank-matching-qa',{recursive:true});await page.screenshot({path:'output/bank-matching-qa/desktop-review.png',fullPage:true});
 await page.setViewport({width:390,height:844});await page.screenshot({path:'output/bank-matching-qa/mobile-review.png',fullPage:true});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth))throw Error('Mobile page overflow');
 await click('Confirm reviewed match');await page.waitForFunction(()=>document.body.innerText.includes('QA accountant'));
 if(posted.statements.length!==2||posted.lines.length!==1)throw Error('Wrong many-to-one request');
 await page.click('button[title="Unmatch group"]');const inputs=await page.$$('input[maxlength="1000"]');await inputs[inputs.length-1].type('Reviewed group unmatch');await click('Confirm group unmatch');
 await page.waitForFunction(()=>document.body.innerText.includes('Unmatched'));await page.screenshot({path:'output/bank-matching-qa/mobile-unmatched.png',fullPage:true});
 if(errors.length)throw Error(errors.join(';'));console.log(JSON.stringify({errors,mobileOverflow:false,manyToOneConfirmed:true,groupUnmatched:unmatched}));
}finally{await browser.close();}
