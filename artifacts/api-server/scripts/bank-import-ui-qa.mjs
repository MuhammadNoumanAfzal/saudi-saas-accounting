import puppeteer from 'puppeteer';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// Render the real component against synthetic API responses; no business data or authentication tokens are used.
const browser=await puppeteer.launch({headless:true});
const errors=[];
try {
  const page=await browser.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.setRequestInterception(true);
  const batch='40000000-0000-4000-8000-000000000006';let mapped=false;
  const columns=['Date','Description','Reference','Debit','Credit'];
  const raw=[['2026-10-03','Example customer receipt','TEST-RECEIPT-001','','575.00'],['2026-10-03','Example bank fee','TEST-FEE-001','10.25','']];
  const moduleSource=await (await fetch('http://localhost:5176/src/components/accounting/bank-statement-workspace.tsx')).text();
  const queryModule=moduleSource.match(/"([^"]+@tanstack_react-query[^\"]+)"/)?.[1];
  if(!queryModule)throw new Error('Could not locate the Vite React Query module.');
  const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
    import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
    import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';import {QueryClient,QueryClientProvider} from '/node_modules/.vite/deps/@tanstack_react-query.js';import '/src/index.css';
    const {BankStatementWorkspace}=await import('/src/components/accounting/bank-statement-workspace.tsx');
    const client=new QueryClient({defaultOptions:{queries:{retry:false}}});ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client},React.createElement('main',{style:{padding:'24px',maxWidth:'1200px',margin:'auto'}},React.createElement(BankStatementWorkspace,{organizationId:'40000000-0000-4000-8000-000000000001',bankAccountId:'40000000-0000-4000-8000-000000000002',branchId:'branch',canEdit:true,onChanged:()=>{}}))));
  </script></body></html>`.replace('/node_modules/.vite/deps/@tanstack_react-query.js',queryModule);
  page.on('request',request=>{
    const url=new URL(request.url());
    if(url.pathname==='/__bank-import-qa')return void request.respond({status:200,contentType:'text/html',body:html});
    if(url.pathname.includes('/api/organizations/')) {
      const headers={'Access-Control-Allow-Origin':'http://localhost:5176','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type, X-File-Name, X-Branch-Id, Authorization','Access-Control-Allow-Methods':'GET, POST, PATCH, OPTIONS'};
      if(request.method()==='OPTIONS')return void request.respond({status:204,headers});
      let body={items:[],total:0};
      if(url.pathname.endsWith('/transactions'))body={items:[{id:batch,date:'2026-10-03',description:'Customer receipt / \u062a\u062d\u0648\u064a\u0644 \u0627\u0644\u0639\u0645\u064a\u0644',reference:'TEST-RECEIPT-001',amount:'575.00',status:'UNMATCHED',matchedLineId:null}],total:1};
      else if(url.pathname.endsWith('/imports')&&request.method()==='POST')body={id:batch,filename:'bank-import-sample.csv',columns,rowCount:2,status:'PREVIEW'};
      else if(url.pathname.endsWith('/mapping')){mapped=true;body={valid:2,invalid:0,duplicates:0};}
      else if(url.pathname.endsWith('/imports/'+batch))body={id:batch,filename:'bank-import-sample.csv',columns,rowCount:2,status:'PREVIEW',mapping:mapped?{date:0,description:1,reference:2,debit:3,credit:4,dateFormat:'YYYY-MM-DD'}:null,revision:mapped?1:0,invalid:0,duplicates:0,rows:mapped?raw.map((row,index)=>({rowNumber:index+2,date:row[0],description:row[1],reference:row[2],amount:index?' -10.25'.trim():'575.00',error:null,duplicate:false})):raw};
      return void request.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
    }
    void request.continue();
  });
  await page.setViewport({width:1366,height:900});
  await page.goto('http://localhost:5176/__bank-import-qa',{waitUntil:'networkidle0'});
  await page.waitForSelector('input[type=file]');
  await (await page.$('input[type=file]')).uploadFile(resolve('output/bank-import-sample.csv'));
  await page.waitForFunction(()=>document.body.innerText.includes('Validate mapping'));
  const selects=await page.$$('label select');
  for(const [index,value] of [[0,'0'],[1,'1'],[2,'2'],[3,'3'],[4,'4']])await selects[index].select(value);
  const buttons=await page.$$('button');
  for(const button of buttons)if((await button.evaluate(el=>el.textContent.trim()))==='Validate mapping')await button.click();
  await page.waitForFunction(()=>{const button=[...document.querySelectorAll('button')].find(el=>el.textContent==='Confirm import');return button&&!button.disabled;});
  await mkdir('output/bank-qa',{recursive:true});
  await page.screenshot({path:'output/bank-qa/desktop-preview.png',fullPage:true});
  await page.setViewport({width:390,height:844});
  await page.screenshot({path:'output/bank-qa/mobile-preview.png',fullPage:true});
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);
  console.log(JSON.stringify({errors,overflow,previewMappingWorks:true}));
  if(errors.length||overflow)throw new Error('Browser QA failed.');
} catch(error) {
  const pages=await browser.pages();const active=pages[pages.length-1];
  console.error({errors,message:error.message,state:await active.evaluate(()=>({text:document.body.innerText,selects:[...document.querySelectorAll('label select')].map(el=>el.value)}))});process.exitCode=1;
} finally {await browser.close();}
