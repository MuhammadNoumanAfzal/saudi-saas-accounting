import puppeteer from 'puppeteer';
import {mkdir} from 'node:fs/promises';
const browser=await puppeteer.launch({headless:true}),errors=[],actions=[];
let status='PENDING',saved=0;
try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
 const source=await(await fetch('http://localhost:5176/src/pages/approvals.tsx')).text();
 const query=source.match(/"([^"]+@tanstack_react-query[^\"]+)"/)?.[1];if(!query)throw new Error('React Query module not found');
 const html=`<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
 import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(t)=>t;window.__vite_plugin_react_preamble_installed__=true;
 import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${query}';import '/src/index.css';
 const {ApprovalsWorkspace}=await import('/src/pages/approvals.tsx');ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement(ApprovalsWorkspace,{org:'qa-org',branch:'qa-branch',actor:'qa-approver',role:'owner'})));
 </script></body></html>`;
 await page.setRequestInterception(true);
 page.on('request',r=>{
  const url=new URL(r.url()),path=url.pathname;
  if(path==='/__approval-qa')return void r.respond({status:200,contentType:'text/html',body:html});
  if(path.includes('/api/organizations/')){
   const headers={'Access-Control-Allow-Origin':'http://localhost:5176','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type, Authorization, X-Branch-Id','Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS'};
   if(r.method()==='OPTIONS')return void r.respond({status:204,headers});
   let body={items:[],total:0};
   if(path.endsWith('/policies')&&r.method()==='PUT'){saved++;body={id:'qa-policy'};}
   else if(path.endsWith('/policies'))body={items:[],total:0};
   else if(path.endsWith('/approvers'))body={items:[{id:'qa-approver',display_name:'Finance approver',email:'finance@example.test',role:'accountant'}],total:1};
   else if(path.endsWith('/approve')||path.endsWith('/post')){actions.push({path,body:JSON.parse(r.postData())});status=path.endsWith('/post')?'POSTED':'APPROVED';body={status};}
   else if(path.endsWith('/BILL/qa-bill'))body={required:true,document:{number:'BILL-QA-001',status:status==='POSTED'?'RECEIVED':'DRAFT'},request:{id:'qa-request',status:status==='POSTED'?'APPROVED':status,approver_ids:['qa-approver'],approved_by:status==='PENDING'?[]:['qa-approver'],requester_id:'qa-creator',creator_id:'qa-creator',prevent_self:true},events:[{id:'1',action:'SUBMIT',actor_id:'qa-creator',reason:null,created_at:'2026-10-03T10:00:00Z'}],total:1};
   else if(path.endsWith('/approvals'))body={items:[{id:'qa-request',document_id:'qa-bill',kind:'BILL',number:'BILL-QA-001',amount:'115.00',currency:'SAR',status:status==='POSTED'?'APPROVED':status,created_at:'2026-10-03T10:00:00Z'}],total:1};
   return void r.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
  }void r.continue();
 });
 const click=async text=>{for(const h of await page.$$('button'))if(await h.evaluate((e,t)=>e.textContent.trim()===t,text)){await h.click();return;}throw new Error('Button not found: '+text);};
 await page.setViewport({width:1366,height:900});await page.goto('http://localhost:5176/__approval-qa',{waitUntil:'networkidle0'});await click('Review');await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(e=>e.textContent.trim()==='Approve'));
 await mkdir('output/approval-qa',{recursive:true});await page.screenshot({path:'output/approval-qa/desktop.png',fullPage:true});
 await page.setViewport({width:390,height:844});await page.screenshot({path:'output/approval-qa/mobile.png',fullPage:true});
 let overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 await click('Approve');await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(e=>e.textContent.trim()==='Receive & post'));await click('Receive & post');
 await page.waitForFunction(()=>!document.body.innerText.includes('Receive & post'));await click('Rules');await page.waitForSelector('fieldset input[type="checkbox"]');await page.click('fieldset input[type="checkbox"]');await click('Save rule');
 await page.waitForNetworkIdle();await page.screenshot({path:'output/approval-qa/mobile-rules.png',fullPage:true});overflow ||= await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 console.log(JSON.stringify({errors,overflow,saved,actions}));if(errors.length||overflow||saved!==1||actions.length!==2||actions[0].body.requestId!=='qa-request')throw new Error('Approval UI QA failed');
}catch(e){console.error(e);process.exitCode=1;}finally{await browser.close();}
