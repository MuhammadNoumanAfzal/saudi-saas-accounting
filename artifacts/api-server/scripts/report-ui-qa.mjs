import puppeteer from 'puppeteer';
import {mkdir} from 'node:fs/promises';

const origin='http://127.0.0.1:5176',org='20000000-0000-4000-8000-000000000001',account='20000000-0000-4000-8000-000000000010';
const browser=await puppeteer.launch({headless:true});
const errors=[],calls=[];
try {
  const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true);
  const source=await(await fetch(origin+'/src/components/reports/financial-report.tsx')).text();
  const queryModule=source.match(/"([^"]+@tanstack_react-query[^"]+)"/)?.[1];
  if(!queryModule)throw new Error('React Query module was not found.');
  const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
    import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
    import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
    import {QueryClient,QueryClientProvider} from '${queryModule}';import '/src/index.css';
    const {FinancialReport}=await import('/src/components/reports/financial-report.tsx');const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
    ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client},React.createElement('main',{style:{padding:'24px',maxWidth:'1200px',margin:'auto'}},React.createElement(FinancialReport,{kind:new URL(location.href).searchParams.get('kind')||'account-ledger'}))));
  </script></body></html>`;
  page.on('request',request=>{
    const url=new URL(request.url()),headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type, X-Branch-Id, Authorization','Access-Control-Allow-Methods':'GET, OPTIONS'};
    if(url.pathname==='/__reports-qa')return void request.respond({status:200,contentType:'text/html',body:html});
    if(url.pathname.startsWith('/api/')){
      if(request.method()==='OPTIONS')return void request.respond({status:204,headers});
      let body={items:[],total:0};
      if(url.pathname==='/api/me')body={preferences:{currentOrganizationId:org,currentBranchId:account},organizations:[{role:'owner',organization:{id:org,legalNameEnglish:'Fixture company'}}]};
      else if(url.pathname.endsWith('/plan-access'))body={features:['server_pdfs'],modules:['reports','accounting']};
      else if(url.pathname.endsWith('/ledger-accounts'))body={items:[{accountId:account,code:'10300',nameEnglish:'Accounts receivable',nameArabic:'Accounts receivable'}],total:1};
      else if(url.pathname.endsWith('/account-ledger')){
        calls.push(Object.fromEntries(url.searchParams));const pageNumber=Number(url.searchParams.get('page')||1);
        body={currency:'SAR',accountNameEn:'Accounts receivable',openingBalance:'100.00',closingBalance:'575.00',totalDebit:'667.00',totalCredit:'192.00',total:30,
          warnings:['Legacy cancellation needs review.'],entries:Array.from({length:pageNumber===1?25:5},(_,n)=>{const index=n+25*(pageNumber-1);return {id:String(index),date:'2026-10-03',reference:'INV-'+index,source:'INVOICE',description:'Consulting and implementation',debit:index===29?'0.00':'23.00',credit:index===29?'192.00':'0.00',runningBalance:index===29?'575.00':String(123+23*index)+'.00'};})};
      } else if(url.pathname.endsWith('/balance-sheet'))body={currency:'SAR',totalAssets:'203.50',totalLiabilities:'13.50',totalEquity:'190.00',difference:'0.00',isBalanced:true,assetsSections:[],liabilitiesSections:[],equitySections:[]};
      return void request.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
    }
    void request.continue();
  });
  await mkdir('output/report-qa',{recursive:true});
  for(const [width,height] of [[1366,900],[390,844]]){
    await page.setViewport({width,height});await page.goto(origin+'/__reports-qa',{waitUntil:'networkidle0'});await page.waitForFunction(()=>document.body.innerText.includes('30 movements'));
    await page.screenshot({path:'output/report-qa/ledger-'+width+'.png',fullPage:true});
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
    if(overflow)throw new Error('Page overflow at width '+width);
    await page.click('button[aria-label="Next ledger page"]');await page.waitForFunction(()=>document.body.innerText.includes('Page 2 of 2'));
    if(!calls.some(c=>c.page==='2'&&c.pageSize==='25'))throw new Error('Pagination did not request a bounded page.');
  }
  await page.goto(origin+'/__reports-qa?kind=balance-sheet',{waitUntil:'networkidle0'});await page.waitForFunction(()=>document.body.innerText.includes('203.50'));
  await page.screenshot({path:'output/report-qa/balance-mobile.png',fullPage:true});
  if(errors.length)throw new Error(errors.join('; '));
  console.log(JSON.stringify({errors,desktopMobileOverflow:false,ledgerPagination:true,requests:calls.length,syntheticData:true}));
}finally{await browser.close();}
