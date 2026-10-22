import puppeteer from 'puppeteer';
import {mkdir} from 'node:fs/promises';
const origin='http://127.0.0.1:5176',browser=await puppeteer.launch({headless:true}),errors=[],actions=[];
try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true);
 const source=await(await fetch(origin+'/src/pages/settings/security.tsx')).text(),query=source.match(/"([^"]+@tanstack_react-query[^"]+)"/)?.[1];
 if(!query)throw Error('Query module unavailable');
 const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
 import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
 import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${query}';import '/src/index.css';
 const {SessionSecurity}=await import('/src/pages/settings/security.tsx');window.__reload=0;window.__signout=false;
 ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement('main',{style:{padding:'16px'}},React.createElement(SessionSecurity,{userId:'synthetic',reload:async()=>window.__reload++,signOut:async()=>window.__signout=true}))));
 </script></body></html>`;
 let reads=0;
 page.on('request',r=>{
  const url=new URL(r.url()),headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
  if(url.pathname==='/__security-qa')return void r.respond({status:200,contentType:'text/html',body:html});
  if(url.pathname.startsWith('/api/security/')){
   if(r.method()==='OPTIONS')return void r.respond({status:204,headers});
   let body;
   if(r.method()==='POST'){actions.push(JSON.parse(r.postData()));body={revoked:1,currentRevoked:!actions.at(-1).preserveCurrent};}
   else{reads++;body={items:[{id:'sess_synthetic_current',current:true,status:'active',lastActiveAt:Date.now()},{id:'sess_synthetic_other',current:false,status:'active',lastActiveAt:Date.now()}],total:2};}
   return void r.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
  }void r.continue();
 });
 await mkdir('output/security-qa',{recursive:true});
 for(const width of [1366,390]){
  await page.setViewport({width,height:844});await page.goto(origin+'/__security-qa',{waitUntil:'networkidle0'});await page.waitForFunction(()=>document.body.innerText.includes('This device'));
  if(await page.$eval('input[type=checkbox]',e=>e.checked))throw Error('Current session preservation must be explicitly selected');
  await page.click('button[aria-label="Refresh account and sessions"]');await page.waitForFunction(()=>window.__reload===1);
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Page overflow '+width);
  await page.screenshot({path:'output/security-qa/sessions-'+width+'.png',fullPage:true});
  await page.click('input[type=checkbox]');await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Revoke sessions')).click());
  await page.waitForSelector('.swal2-confirm');await page.screenshot({path:'output/security-qa/confirm-'+width+'.png',fullPage:true});
  await page.click('.swal2-confirm');await page.waitForFunction(()=>document.body.innerText.includes('1 sessions revoked.'));
  if(await page.evaluate(()=>window.__signout))throw Error('Explicit preservation was ignored');
 }
 if(actions.length!==2||actions.some(a=>a.preserveCurrent!==true)||errors.length)throw Error(JSON.stringify({actions,errors}));
 console.log(JSON.stringify({desktopMobile:true,overflow:false,explicitPreservation:true,refreshCalls:reads,mockedRevocations:actions.length,realSessionsModified:false,errors}));
}finally{await browser.close();}
