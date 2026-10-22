import {describe,it,expect,vi} from 'vitest';
import {normalizeManualLines,validateManualLineOwnership,manualJournalTotal} from './manualJournalValidation';
import {journalBalance,openingBalanceWarnings} from '@workspace/platform-core';
vi.mock('@workspace/db',()=>({db:{}}));
const cash='10000000-0000-4000-8000-000000000001',ar='10000000-0000-4000-8000-000000000002',ap='10000000-0000-4000-8000-000000000003',equity='10000000-0000-4000-8000-000000000004',party='10000000-0000-4000-8000-000000000005';
const accounts=[{id:cash,code:'10100',type:'ASSET',nameEnglish:'Cash'},{id:ar,code:'10300',type:'ASSET',nameEnglish:'Accounts Receivable'},{id:ap,code:'20100',type:'LIABILITY',nameEnglish:'Accounts Payable'},{id:equity,code:'30300',type:'EQUITY'}];
const line=(accountId:string,debit:string,credit='0',partyId?:string)=>({accountId,debit,credit,partyId});
describe('Manual journal amounts and opening balances',()=>{
 it('rejects a zero voucher, negative amounts, excess precision and both sides on one line',()=>{
  for(const rows of [[line(cash,'0'),line(equity,'0')],[line(cash,'-1'),line(equity,'0','1')],[line(cash,'1.001'),line(equity,'0','1.001')],[line(cash,'1','1'),line(equity,'1','1')]])expect(()=>normalizeManualLines(rows)).toThrow();
 });
 it('balances four lines exactly and detects a one-cent difference when a line changes or is removed',()=>{
  const rows=[line(cash,'0.10'),line(ar,'0.20','0',party),line(ap,'0','0.05',party),line(equity,'0','0.25')];
  expect(journalBalance(rows)).toMatchObject({balanced:true,debit:'0.30',credit:'0.30',difference:'0.00'});
  expect(manualJournalTotal(normalizeManualLines(rows),'debit')).toBe('0.30');
  expect(journalBalance([...rows.slice(0,3),line(equity,'0','0.24')])).toMatchObject({balanced:false,difference:'0.01'});
  expect(journalBalance(rows.slice(1))).toMatchObject({balanced:false,difference:'0.10'});
 });
 it('handles multi-account opening balances without floating-point loss',()=>{
  const rows=[line(cash,'10000'),line(ar,'5000','0',party),line(ap,'0','3000',party),line(equity,'0','12000')];
  expect(journalBalance(rows).balanced).toBe(true);expect(openingBalanceWarnings(rows,accounts)).toEqual([]);
  const abnormal=[line(ap,'1000','0',party),line(equity,'0','1000')];
  expect(openingBalanceWarnings(abnormal,accounts)[0]).toContain('normally requires a Credit balance');
  expect(openingBalanceWarnings([line(ap,'1000','0',party),line(cash,'0','1000')],accounts,true)).toEqual(expect.arrayContaining([expect.stringContaining('normally requires a Credit balance')]));
  expect(openingBalanceWarnings([line(cash,'0','100'),line(equity,'100')],accounts)[0]).toContain('normally requires a Debit balance');
 });
 it('does not warn on routine AP settlement or AR credit adjustments',()=>{
  expect(openingBalanceWarnings([line(ap,'1000','0',party),line(cash,'0','1000')],accounts)).toEqual([]);
  expect(journalBalance([line(cash,'0'),line(equity,'0')]).balanced).toBe(false);
 });
});
describe('Control-account attribution',()=>{
 const executor=(roles:{id:string;role:string}[]=[])=>({execute:vi.fn().mockResolvedValueOnce({rows:accounts}).mockResolvedValueOnce({rows:roles})}) as any;
 it('requires a customer/supplier for manual AR/AP lines',async()=>{
  await expect(validateManualLineOwnership('org',null,normalizeManualLines([line(ar,'1'),line(equity,'0','1')]),executor())).rejects.toThrow('Customer');
  await expect(validateManualLineOwnership('org',null,normalizeManualLines([line(cash,'1'),line(ap,'0','1')]),executor())).rejects.toThrow('Supplier');
 });
 it('accepts matching roles and rejects wrong-role or foreign/unscoped parties',async()=>{
  const rows=normalizeManualLines([line(ar,'1','0',party),line(equity,'0','1')]);
  await expect(validateManualLineOwnership('org',null,rows,executor([{id:party,role:'customer'}]))).resolves.toBeUndefined();
  for(const roles of [[],[{id:party,role:'supplier'}]])await expect(validateManualLineOwnership('org',null,rows,executor(roles))).rejects.toThrow('match');
 });
 it('rejects attribution on non-control accounts and inactive/foreign accounts',async()=>{
  const rows=normalizeManualLines([line(cash,'1','0',party),line(equity,'0','1')]);
  await expect(validateManualLineOwnership('org',null,rows,executor([{id:party,role:'customer'}]))).rejects.toThrow('match');
  await expect(validateManualLineOwnership('org',null,rows,{execute:async()=>({rows:[]})} as any)).rejects.toThrow('inactive');
 });
});
