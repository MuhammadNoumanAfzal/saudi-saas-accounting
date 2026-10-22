import express from 'express';
import request from 'supertest';
import { beforeEach, describe, it, expect, vi, afterAll } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { partyStatementHandler } from './partyStatementHandler';
import { requireModule } from '../middlewares/moduleEntitlement';
import { statementPdf } from './partyStatementExport';
import { closeInvoicePdfBrowser } from './invoicePdf';
import type { PartyStatement } from './partyStatement';
const org='10000000-0000-4000-8000-000000000001',party='10000000-0000-4000-8000-000000000003';
vi.mock('./branchScope',()=>({getActiveBranchId:async()=> 'branch-A'}));
vi.mock('../middlewares/auth',()=>({getOrCreateLocalUser:async(req:express.Request)=>req.header('x-test-auth')?{id:'test'}:null,getMembership:async(_u:string,o:string)=>o===org?{role:'owner',status:'ACTIVE'}:null}));
vi.mock('./moduleEntitlements',()=>({hasModuleEntitlement:async()=>true}));
const sample:PartyStatement={partyType:'CUSTOMER',partyId:party,partyName:'Riyadh Trading Company',partyNameAr:'\u0634\u0631\u0643\u0629 \u0627\u0644\u0631\u064a\u0627\u0636',organizationName:'Example Saudi Company',currency:'SAR',startDate:'2026-10-01',endDate:'2026-10-03',openingBalance:'100.00',totalDebit:'50.00',totalCredit:'20.00',closingBalance:'130.00',aging:{current:'50.00',days1to30:'80.00',days31to60:'0.00',days61to90:'0.00',days90plus:'0.00'},overdueAmount:'80.00',unappliedAmount:'0.00',entries:[{id:'entry',date:'2026-10-01',type:'INVOICE',reference:'INV-100',description:'Consulting / \u0627\u0633\u062a\u0634\u0627\u0631\u0627\u062a',debit:'50.00',credit:'0.00',balance:'150.00'}],overdue:[{id:'invoice',reference:'INV-90',date:'2026-09-01',dueDate:'2026-09-03',outstanding:'80.00',daysOverdue:30}],unapplied:[],total:1,overdueCount:1,unappliedCount:0,page:1,pageSize:25,unpostedDocumentCount:0};
describe('Statement endpoint and PDF',()=>{
  const load=vi.fn(),app=express();
  app.get('/organizations/:organizationId/reports/customer-statement',requireModule('reports'),(req,res,next)=>{if(req.header('x-plan')==='plus')res.locals.planAccess={features:['better_ledgers']};next();},partyStatementHandler('customer',load));
  const url=`/organizations/${org}/reports/customer-statement?customerId=${party}`;
  beforeEach(()=>load.mockReset().mockResolvedValue({...sample}));
  afterAll(closeInvoicePdfBrowser);
  it('denies unauthenticated and cross-organization requests before loading',async()=>{
    expect((await request(app).get(url)).status).toBe(401);
    expect((await request(app).get(url.replace(org,party)).set('x-test-auth','yes')).status).toBe(403);expect(load).not.toHaveBeenCalled();
  });
  it('validates filters and returns 404 for foreign/missing parties',async()=>{
    expect((await request(app).get(url+'&pageSize=500').set('x-test-auth','yes')).status).toBe(400);
    load.mockResolvedValue(null);expect((await request(app).get(url).set('x-test-auth','yes')).status).toBe(404);
  });
  it('exports authenticated real Excel files and rejects oversize exports',async()=>{
    const r=await request(app).get(url+'&format=xlsx').set('x-test-auth','yes');expect(r.status).toBe(200);expect(r.headers['content-type']).toContain('spreadsheetml');
    expect(load.mock.calls[0].slice(0,4)).toEqual(['customer',org,party,'branch-A']);
    load.mockResolvedValue({...sample,total:5001});expect((await request(app).get(url+'&format=csv').set('x-test-auth','yes')).status).toBe(422);
  });
  it('renders readable bilingual statement PDF',async()=>{
    const buffer=await statementPdf(sample);expect(buffer.subarray(0,5).toString()).toBe('%PDF-');
    const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs'),task=pdfjs.getDocument({data:new Uint8Array(buffer)});
    try {
      const document=await task.promise,page=await document.getPage(1),content=await page.getTextContent();
      const text=content.items.map(item=>'str' in item?item.str:'').join(' ');expect(text).toContain('130.00');expect(text).toMatch(/[\u0600-\u06ff]/);expect(document.numPages).toBe(1);
      if(process.env.PDF_WRITE_QA==='true') {
        const directory=resolve(process.cwd(),'../../output/pdf');await mkdir(directory,{recursive:true});await writeFile(resolve(directory,'customer-statement-sample.pdf'),buffer);
        const viewport=page.getViewport({scale:1.5}),canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
        await page.render({canvas:canvas as never,canvasContext:canvas.getContext('2d') as never,viewport}).promise;
        await writeFile(resolve(directory,'customer-statement-sample.png'),canvas.toBuffer('image/png'));
      }
    } finally {await task.destroy();}
  },60000);
  it('does not leak Premium aging into Plus JSON or CSV statements',async()=>{
    const json=await request(app).get(url).set('x-test-auth','yes').set('x-plan','plus');
    expect(json.status).toBe(200);expect(json.body.aging).toBeUndefined();expect(json.body.agingIncluded).toBe(false);
    const csv=await request(app).get(url+'&format=csv').set('x-test-auth','yes').set('x-plan','plus');
    expect(csv.status).toBe(200);expect(csv.text).not.toContain('Aging');expect(csv.text).toContain('Opening balance');
  });
});
