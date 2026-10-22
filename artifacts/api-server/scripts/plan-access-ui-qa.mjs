import puppeteer from 'puppeteer';
import {mkdir} from 'node:fs/promises';
const browser=await puppeteer.launch({headless:true});
const errors=[];
try {
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true);
 const source=await (await fetch('http://localhost:5176/src/hooks/use-plan-access.ts')).text();
 const queryModule=source.match(/"([^"]+@tanstack_react-query[^"]+)"/)?.[1];
 if(!queryModule)throw new Error('Vite React Query module not found');
 const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
 import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
 import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '${queryModule}';import '/src/index.css';
 const {PlanGate}=await import('/src/components/plan-gate.tsx');const {PlanPackaging}=await import('/src/components/settings/plan-packaging.tsx');
 const {featuresForPlan,PLAN_MODULES}=await import('/@fs/F:/saudi-saas-accounting/lib/platform-core/src/index.ts');
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}}),org='70000000-0000-4000-8000-000000000001';
 window.setPlan=plan=>client.setQueryData(['plan-access',org],{planKey:plan,active:true,modules:PLAN_MODULES[plan],features:featuresForPlan(plan),grandfathered:[]});
 window.setPlan('starter');
 ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client},React.createElement('main',{style:{padding:'24px',maxWidth:'1100px',margin:'auto'}},
 React.createElement(PlanGate,{organizationId:org,feature:'bank_import_matching'},React.createElement('div',{id:'allowed'},'Bank import allowed')),
 React.createElement(PlanPackaging,{organizationId:org}))));
 </script></body></html>`;
 page.on('request',req=>{const url=new URL(req.url());if(url.pathname==='/__plan-qa')return void req.respond({status:200,contentType:'text/html',body:html});void req.continue();});
 await page.setViewport({width:1366,height:900});await page.goto('http://localhost:5176/__plan-qa',{waitUntil:'networkidle0'});
 await page.waitForFunction(()=>document.body.innerText.toLowerCase().includes('bank import matching is locked'));
 if(await page.$('#allowed'))throw new Error('Starter mounted the protected child');
 const cta=await page.$('a[href="/settings/modules#plans"]');if(!cta)throw new Error('Upgrade CTA missing');
 await mkdir('output/plan-qa',{recursive:true});await page.screenshot({path:'output/plan-qa/starter-desktop.png',fullPage:true});
 await page.evaluate(()=>window.setPlan('plus'));await page.waitForFunction(()=>document.body.innerText.toLowerCase().includes('bank import matching is locked'));
 if(await page.$('#allowed'))throw new Error('Plus mounted Premium import');
 await page.setViewport({width:390,height:844});await page.screenshot({path:'output/plan-qa/plus-mobile.png',fullPage:true});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 await page.evaluate(()=>window.setPlan('premium'));await page.waitForSelector('#allowed');
 console.log(JSON.stringify({errors,overflow,starterLocked:true,plusLocked:true,premiumAllowed:true,upgradeCTA:true}));
 if(errors.length||overflow)throw new Error('Plan UI QA failed');
}catch(error){
 const pages=await browser.pages();console.error({errors,message:error.message,text:await pages[pages.length-1].evaluate(()=>document.body.innerText)});process.exitCode=1;
}finally{await browser.close();}

