import express from 'express';
import request from 'supertest';
import { beforeEach,describe,it,expect,vi,afterAll } from 'vitest';
import { closeInvoicePdfBrowser } from './invoicePdf';
import { financialReportHandler } from './financialReportHandler';
const mocks=vi.hoisted(()=>({execute:vi.fn(),transaction:vi.fn(),branch:vi.fn()}));
vi.mock('@workspace/db',()=>({db:{transaction:mocks.transaction}}));
vi.mock('./branchScope',()=>({getActiveBranchId:mocks.branch}));
const org='20000000-0000-4000-8000-000000000001',account='20000000-0000-4000-8000-000000000010';
const ledger={total:2,entries:[{id:'one',date:'2026-10-01',reference:'REF',source:'INVOICE',description:'Test',debit:'115.00',credit:'0.00',runningBalance:'115.00'}],openingBalance:'0.00',closingBalance:'63.50',totalDebit:'126.50',totalCredit:'63.00'};
describe('Report endpoint contracts',()=>{
  afterAll(closeInvoicePdfBrowser,60000);
  const app=express();
  app.use((req,res,next)=>{
    if(req.header('x-user')!=='test')return void res.status(401).json({error:'Unauthorized'});
    if(!req.path.includes(org))return void res.status(403).json({error:'Organization access denied'});
    res.locals.partyMembership={role:req.header('x-role')||'accountant',branchId:account};
    res.locals.planAccess={features:req.header('x-premium')?['server_pdfs']:[]};next();
  });
  app.get('/organizations/:organizationId/reports/account-ledger',financialReportHandler('account-ledger'));
  const url='/organizations/'+org+'/reports/account-ledger?accountId='+account;
  beforeEach(()=>{
    mocks.branch.mockReset().mockResolvedValue(account);
    mocks.execute.mockReset().mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[{report:ledger}]}).mockResolvedValueOnce({rows:[{legacyJournalCount:'0'}]});
    mocks.transaction.mockReset().mockImplementation(callback=>callback({execute:mocks.execute}));
  });
  it('blocks authentication, foreign organization, disallowed role and invalid filters before financial queries',async()=>{
    expect((await request(app).get(url)).status).toBe(401);
    expect((await request(app).get(url.replace(org,account)).set('x-user','test')).status).toBe(403);
    expect((await request(app).get(url).set('x-user','test').set('x-role','sales')).status).toBe(403);
    expect((await request(app).get(url+'&pageSize=101').set('x-user','test')).status).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it('returns a bounded snapshot and compatible CSV totals from the same report object',async()=>{
    const response=await request(app).get(url).set('x-user','test');expect(response.status).toBe(200);expect(response.body.closingBalance).toBe('63.50');
    expect(response.body.branchId).toBe(account);expect(mocks.execute).toHaveBeenCalledTimes(3);
    mocks.execute.mockReset().mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[{report:ledger}]}).mockResolvedValueOnce({rows:[{legacyJournalCount:'0'}]});
    const csv=await request(app).get(url+'&format=csv').set('x-user','test');expect(csv.status).toBe(200);expect(csv.text).toContain('63.50');
  });
  it('does not return a foreign account, truncated exports, or unentitled PDF',async()=>{
    mocks.execute.mockReset().mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[]});
    expect((await request(app).get(url).set('x-user','test')).status).toBe(404);
    mocks.execute.mockReset().mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[{report:{...ledger,total:5001}}]}).mockResolvedValueOnce({rows:[{}]});
    expect((await request(app).get(url+'&format=csv').set('x-user','test')).status).toBe(422);
    expect((await request(app).get(url+'&format=pdf').set('x-user','test')).status).toBe(403);
  });
  it('exports actual Excel and server PDF with the same closing balance',async()=>{
    const excel=await request(app).get(url+'&format=xlsx').set('x-user','test');
    expect(excel.status).toBe(200);expect(excel.headers['content-type']).toContain('spreadsheetml');
    mocks.execute.mockReset().mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[{report:ledger}]}).mockResolvedValueOnce({rows:[{legacyJournalCount:'0'}]});
    const pdf=await request(app).get(url+'&format=pdf').set('x-user','test').set('x-premium','yes');
    expect(pdf.status).toBe(200);expect(pdf.body.subarray(0,5).toString()).toBe('%PDF-');
    const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs'),task=pdfjs.getDocument({data:new Uint8Array(pdf.body)});
    try{const document=await task.promise,page=await document.getPage(1),content=await page.getTextContent();
      expect(content.items.map(item=>'str' in item?item.str:'').join(' ')).toContain('63.50');
    }finally{await task.destroy();}
  },60000);
});
