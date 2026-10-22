import express, { Router, type RequestHandler } from 'express';
import { sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { db } from '@workspace/db';
import { requireAuthentication } from '../middlewares/auth';
import { requireModule } from '../middlewares/moduleEntitlement';
import { getActiveBranchId } from '../lib/branchScope';
import { isUuid } from '../lib/partyStatement';
import { reverseBankAdjustment } from '../lib/bankAdjustmentReversal';
import { bankDate } from '../lib/bankJournal';
import {periodFailure} from '../lib/accountingPeriods';
import {createMatchingGroup,unmatchMatchingGroup,matchingItems} from '../lib/bankMatchingGroups';
import { BankImportError, MAX_BANK_FILE_BYTES, parseBankFile } from '../lib/bankImportParser';
import { requireImportBank, requireBatch, mapImport, commitImport, importLock, candidatesQuery, matchBankTransaction, autoMatchBank, unmatchBankTransaction, adjustBankTransaction } from '../lib/bankStatementService';

const router=Router();
router.use(requireAuthentication);
router.use('/organizations/:organizationId',requireModule('banking', ['/banking']));
const root='/organizations/:organizationId/banking/accounts/:bankAccountId';
const handler=(action:(req:express.Request,res:express.Response,org:string,bank:string,branch:string|null,actor:string)=>Promise<unknown>,mutation=false):RequestHandler=>async(req,res)=>{
  try {
    const org=String(req.params.organizationId),bank=String(req.params.bankAccountId);
    if(!isUuid(org)||!isUuid(bank)||['batchId','transactionId','groupId'].some(key=>req.params[key] && !isUuid(String(req.params[key]))))throw new BankImportError('Valid IDs are required.');
    if(mutation && !['owner','admin','accountant'].includes(String(res.locals.partyMembership?.role).toLowerCase()))throw new BankImportError('Only owners, admins and accountants can modify bank statements.',403);
    const branch=await getActiveBranchId(req,res,org),actor=String(res.locals.partyUser?.id || 'system');
    await requireImportBank(db,org,bank,branch);res.set('Cache-Control','private, no-store');
    res.json(await action(req,res,org,bank,branch,actor));
  }catch(error){let failure=periodFailure(error) as {statusCode?:number;message?:string;code?:string;cause?:any};
    if(!failure.statusCode&&failure.cause?.code)failure=failure.cause;
    if(failure.statusCode)return void res.status(failure.statusCode).json({error:failure.message});
    if(failure.code==='23514')return void res.status(409).json({error:'Matching conflicts with existing allocations or immutable financial history. Refresh and review the remaining amounts.'});
    if(failure.code==='23505')return void res.status(409).json({error:'This transaction or journal line was already imported/matched. Refresh and retry.'});
    req.log?.error({err:error},'Bank statement request failed');res.status(503).json({error:'Bank statement operation could not be completed. No partial changes were saved.'});
  }
};
export function bankPage(query:express.Request['query']) {
  const number=(value:unknown,fallback:number,max:number)=>{if(value==null)return fallback;if(!/^\d+$/.test(String(value))||Number(value)<1||Number(value)>max)throw new BankImportError('Invalid pagination.');return Number(value);};
  return {page:number(query.page,1,100000),size:number(query.pageSize,25,100)};
}
router.get(root+'/matching-items',handler(async(req,_res,org,bank,branch)=>{const {page,size}=bankPage(req.query);return matchingItems(org,bank,branch,String(req.query.side||'statements'),page,size,String(req.query.search||''));}));
router.post(root+'/matching-groups',handler(async(req,_res,org,bank,branch,actor)=>createMatchingGroup(org,bank,branch,actor,req.body),true));
router.post(root+'/matching-groups/:groupId/unmatch',handler(async(req,_res,org,bank,branch,actor)=>unmatchMatchingGroup(org,bank,branch,actor,String(req.params.groupId),req.body?.reason,req.body?.date),true));
router.get(root+'/matching-groups',handler(async(req,_res,org,bank,branch)=>{
 const {page,size}=bankPage(req.query),scope=sql`organization_id=${org} and bank_account_id=${bank} and branch_id is not distinct from ${branch}::uuid`;
 return {items:(await db.execute(sql`select g.id,g.reason,g.actor_id as "actorId",g.created_at as "createdAt",g.reversed_at as "reversedAt",g.reversal_reason as "reversalReason",g.reversed_by as "reversedBy",g.fee_journal_id as "feeJournalId",g.reversal_journal_id as "reversalJournalId",g.fee_details as fee,
  (select jsonb_agg(jsonb_build_object('transactionId',a.transaction_id,'lineId',a.line_id,'amount',a.amount::text)) from bank_matching_allocations a where a.group_id=g.id) as allocations
  from bank_matching_groups g where ${scope} order by created_at desc,id limit ${size} offset ${(page-1)*size}`)).rows,
  total:(await db.execute(sql`select count(*)::int as total from bank_matching_groups where ${scope}`)).rows[0].total};
}));
router.post(root+'/imports',express.raw({type:'application/octet-stream',limit:MAX_BANK_FILE_BYTES}),handler(async(req,_res,org,bank,branch,actor)=>{
  if(!Buffer.isBuffer(req.body))throw new BankImportError('Send the file as application/octet-stream.');
  let filename:string;try{filename=decodeURIComponent(String(req.headers['x-file-name'] || ''));}catch{throw new BankImportError('Invalid filename.');}
  filename=filename.replace(/[\\/\x00-\x1f]/g,'_').slice(0,255);
  const parsed=await parseBankFile(req.body,filename,String(req.query.delimiter || ','));
  if(!parsed.rows.length)throw new BankImportError('Statement has no data rows.');
  const result=await db.execute(sql`insert into bank_import_batches(organization_id,branch_id,bank_account_id,filename,file_hash,columns,raw_rows,row_count,created_by)
    values(${org},${branch},${bank},${filename},${createHash('sha256').update(req.body).digest('hex')},${JSON.stringify(parsed.columns)}::jsonb,${JSON.stringify(parsed.rows)}::jsonb,${parsed.rows.length},${actor})
    returning id,filename,columns,row_count as "rowCount",status`);return result.rows[0];
},true));
router.get(root+'/imports',handler(async(req,_res,org,bank,branch)=>{
  const {page,size}=bankPage(req.query);
  const scope=sql`organization_id=${org} and bank_account_id=${bank} ${branch?sql`and branch_id=${branch}`:sql``}`;
  const rows=await db.execute(sql`select id,filename,status,row_count as "rowCount",imported_count as "importedCount",duplicate_count as "duplicateCount",created_at as "createdAt",created_by as "createdBy",committed_at as "committedAt" from bank_import_batches where ${scope} order by created_at desc,id limit ${size} offset ${(page-1)*size}`);
  const count=await db.execute(sql`select count(*)::int as total from bank_import_batches where ${scope}`);return {items:rows.rows,total:count.rows[0].total,page};
}));
router.get(root+'/imports/:batchId',handler(async(req,_res,org,bank,branch)=>{
  const {page,size}=bankPage(req.query),batchId=String(req.params.batchId);
  // Return only the requested slice; the uploaded file and all raw rows stay on the server.
  const batch=await db.execute(sql`select id,filename,status,revision,columns,mapping,row_count as "rowCount",imported_count as "importedCount",duplicate_count as "duplicateCount",
    (select count(*) from jsonb_array_elements(coalesce(mapped_rows,'[]'::jsonb)) r where r->>'error' is not null)::int as invalid,
    (select count(*) from jsonb_array_elements(coalesce(mapped_rows,'[]'::jsonb)) r where r->>'duplicate'='true')::int as duplicates,
    coalesce((select jsonb_agg(value order by ord) from jsonb_array_elements(case when mapped_rows is null then raw_rows else mapped_rows end) with ordinality r(value,ord)
      where ord>${(page-1)*size} and ord<=${page*size}),'[]'::jsonb) as rows
    from bank_import_batches where id=${batchId} and organization_id=${org} and bank_account_id=${bank} ${branch?sql`and branch_id=${branch}`:sql``}`);
  if(!batch.rows.length)throw new BankImportError('Import batch not found.',404);return {...batch.rows[0],page,pageSize:size};
}));
router.patch(root+'/imports/:batchId/mapping',handler(async(req,_res,org,bank,branch)=>mapImport(org,bank,String(req.params.batchId),branch,req.body?.mapping),true));
router.post(root+'/imports/:batchId/commit',handler(async(req,_res,org,bank,branch)=>{
  if(!Number.isInteger(req.body?.revision)||req.body.revision<1)throw new BankImportError('A validated preview revision is required.');
  return commitImport(org,bank,String(req.params.batchId),branch,req.body.revision);
},true));
router.get(root+'/transactions',handler(async(req,_res,org,bank,branch)=>{
  const {page,size}=bankPage(req.query),status=String(req.query.status || 'ALL');
  if(!['ALL','UNMATCHED','MATCHED','ADJUSTED','PARTIAL','GROUP_MATCHED'].includes(status))throw new BankImportError('Invalid transaction status filter.');
  const allocation=sql`coalesce((select sum(a.amount) from bank_matching_allocations a where a.transaction_id=bank_statement_transactions.id and a.active),0)`;
  const statusCondition=status==='ALL'?sql``:status==='UNMATCHED'?sql`and status='UNMATCHED' and ${allocation}=0`:status==='PARTIAL'?sql`and status='UNMATCHED' and abs(${allocation})>0 and abs(${allocation})<abs(amount)`:status==='GROUP_MATCHED'?sql`and status='UNMATCHED' and abs(${allocation})=abs(amount)`:sql`and status=${status}`;
  const search=String(req.query.search || '').trim().slice(0,100);
  const conditions=sql`organization_id=${org} and bank_account_id=${bank} ${branch?sql`and branch_id=${branch}`:sql``}
    ${statusCondition} ${search?sql`and (description ilike ${'%'+search+'%'} or reference ilike ${'%'+search+'%'})`:sql``}`;
  const rows=await db.execute(sql`select id,transaction_date as date,description,reference,amount,status,matched_line_id as "matchedLineId",matched_at as "matchedAt",matched_by as "matchedBy",batch_id as "batchId",
    coalesce((select sum(a.amount) from bank_matching_allocations a where a.transaction_id=bank_statement_transactions.id and a.active),0)::numeric(18,2)::text as "allocatedAmount",
    case when status='UNMATCHED' and abs(${allocation})=abs(amount) then 'GROUP_MATCHED' when status='UNMATCHED' and ${allocation}<>0 then 'PARTIAL' else status end as "matchingStatus",
    (select journal_entry_id from journal_entry_lines where id=matched_line_id) as "adjustmentJournalId",
    (select r.id from bank_adjustment_reversals r where r.transaction_id=bank_statement_transactions.id order by r.created_at desc,r.id desc limit 1) as "lastReversalId"
    from bank_statement_transactions
    where ${conditions} order by transaction_date desc,id limit ${size} offset ${(page-1)*size}`);
  const count=await db.execute(sql`select count(*)::int as total from bank_statement_transactions where ${conditions}`);return {items:rows.rows,total:count.rows[0].total,page};
}));
router.get(root+'/transactions/:transactionId/candidates',handler(async(req,_res,org,bankId,branch)=>{
  const {page,size}=bankPage(req.query),bank=await requireImportBank(db,org,bankId,branch);
  if(page!==1)throw new BankImportError('Candidate search is limited to the 100 closest eligible movements.');
  return {items:(await db.execute(candidatesQuery(org,bank,branch,String(req.params.transactionId),size))).rows};
}));
router.get(root+'/adjustment-accounts',handler(async(req,_res,org)=>{
  const {page,size}=bankPage(req.query),search=String(req.query.search || '').trim().slice(0,100);
  const scope=sql`a.organization_id=${org} and a.status='ACTIVE' and a.is_control_account=false and a.code not in ('10300','20100')
    and not exists(select 1 from bank_accounts b where b.account_id=a.id) ${search?sql`and (a.name_english ilike ${'%'+search+'%'} or a.code ilike ${'%'+search+'%'})`:sql``}`;
  const rows=await db.execute(sql`select a.id,a.code,a.name_english as name from accounts a where ${scope} order by a.code,a.id limit ${size} offset ${(page-1)*size}`);
  const count=await db.execute(sql`select count(*)::int as total from accounts a where ${scope}`);return {items:rows.rows,total:count.rows[0].total};
}));
router.post(root+'/auto-match',handler(async(_req,_res,org,bank,branch,actor)=>autoMatchBank(org,bank,branch,actor),true));
router.post(root+'/transactions/:transactionId/match',handler(async(req,_res,org,bankId,branch,actor)=>{
  const lineId=String(req.body?.lineId || '');if(!isUuid(lineId))throw new BankImportError('Select a valid posted journal line.');
  return db.transaction(async tx=>{await importLock(tx,org);const bank=await requireImportBank(tx,org,bankId,branch);await matchBankTransaction(tx,org,bank,branch,String(req.params.transactionId),lineId,actor);return {matched:true};});
},true));
router.post(root+'/transactions/:transactionId/unmatch',handler(async(req,_res,org,bank,branch,actor)=>unmatchBankTransaction(org,bank,branch,String(req.params.transactionId),actor),true));
router.post(root+'/transactions/:transactionId/adjustment',handler(async(req,_res,org,bank,branch,actor)=>{
  const counter=String(req.body?.counterAccountId || '');if(!isUuid(counter))throw new BankImportError('Select a counter account.');
  const acknowledgment=req.body?.afterReversalId;
  if(acknowledgment!=null&&!isUuid(String(acknowledgment)))throw new BankImportError('Valid reversal acknowledgment required.');
  return adjustBankTransaction(org,bank,branch,String(req.params.transactionId),counter,actor,acknowledgment);
},true));
router.post(root+'/transactions/:transactionId/reverse',handler(async(req,_res,org,bank,branch,actor)=>{
  const original=String(req.body?.originalJournalId||'');
  if(!isUuid(original))throw new BankImportError('Select the current adjustment journal.');
  return reverseBankAdjustment(org,bank,branch,String(req.params.transactionId),original,req.body?.reason,req.body?.date,actor);
},true));
router.get(root+'/period-locks',handler(async(req,_res,org,_bank,branch)=>{
  const {page,size}=bankPage(req.query);
  const scope=sql`organization_id=${org} and (branch_id is null or branch_id=${branch}::uuid)`;
  return {items:(await db.execute(sql`select id,start_date as "startDate",end_date as "endDate",reason,actor_id as "actorId",created_at as "createdAt" from bank_adjustment_period_locks where ${scope} order by created_at desc,id limit ${size} offset ${(page-1)*size}`)).rows,
   total:(await db.execute(sql`select count(*)::int as total from bank_adjustment_period_locks where ${scope}`)).rows[0].total};
}));
router.post(root+'/period-locks',handler(async(req,res,org,_bank,branch,actor)=>{
  if(!['owner','admin'].includes(res.locals.partyMembership?.role))throw new BankImportError('Only owners/admins can close bank adjustment periods.',403);
  const start=bankDate(req.body?.startDate),end=bankDate(req.body?.endDate),reason=typeof req.body?.reason==='string'?req.body.reason.trim():'';
  if(start>end||reason.length<5||reason.length>1000)throw new BankImportError('Valid period dates and a 5-1000 character reason are required.');
  return db.transaction(async tx=>{await importLock(tx,org);return (await tx.execute(sql`insert into bank_adjustment_period_locks(organization_id,branch_id,start_date,end_date,reason,actor_id)
   values(${org},${branch},${start},${end},${reason},${actor}) returning id`)).rows[0];});
},true));
router.get(root+'/transactions/:transactionId/events',handler(async(req,_res,org,bank,branch)=>{
  const {page,size}=bankPage(req.query);
  const scope=sql`e.organization_id=${org} and t.bank_account_id=${bank} and t.id=${String(req.params.transactionId)} ${branch?sql`and t.branch_id=${branch}`:sql``}`;
  return {items:(await db.execute(sql`select e.action,e.line_id as "lineId",e.actor_id as "actorId",e.created_at as "createdAt",e.details,
    (select journal_entry_id from journal_entry_lines where id=e.line_id) as "journalEntryId" from bank_statement_events e
    join bank_statement_transactions t on t.id=e.transaction_id where ${scope} order by e.created_at desc,e.id limit ${size} offset ${(page-1)*size}`)).rows,
    total:(await db.execute(sql`select count(*)::int as total from bank_statement_events e join bank_statement_transactions t on t.id=e.transaction_id where ${scope}`)).rows[0].total};
}));
router.use(((error:any,_req:express.Request,res:express.Response,next:express.NextFunction)=>{
  if(error.type==='entity.too.large')return void res.status(413).json({error:'Bank statement uploads are limited to 2 MB.'});next(error);
}) as express.ErrorRequestHandler);
export default router;
