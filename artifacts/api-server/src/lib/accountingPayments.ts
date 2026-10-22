import {createHash} from 'node:crypto';
import {sql} from 'drizzle-orm';
import {db} from '@workspace/db';
import {postJournalEntry} from './accountingPost';
import {accountingError, moneyUnits, moneyText, paymentInput} from './accountingMoney';

export async function recordDocumentPayment(input: {
  organizationId: string; branchId: string | null; documentId: string;
  kind: 'INVOICE' | 'BILL'; actorId: string; body: any; key: unknown;
}) {
  const p = paymentInput(input.body,input.key);
  const fingerprint = createHash('sha256').update(JSON.stringify({kind:input.kind,id:input.documentId,branch:input.branchId,...p})).digest('hex');
  return db.transaction(async tx => {
    // Same organization lock as posting/approval workers; always acquired before document locks.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.organizationId}),1)`);
    const table = input.kind === 'INVOICE' ? sql`invoices` : sql`purchase_bills`;
    const result = await tx.execute(sql`select * from ${table} where organization_id=${input.organizationId}::uuid and id=${input.documentId}::uuid
      ${input.branchId ? sql`and branch_id=${input.branchId}::uuid` : sql``} for update`);
    const d = result.rows[0] as any;
    if (!d) throw accountingError('Document not found in this organization/branch.',404);
    const old = await tx.execute(sql`select * from accounting_payment_requests where organization_id=${input.organizationId}::uuid and idempotency_key=${p.key}::uuid`);
    if (old.rows.length) {
      if (old.rows[0].fingerprint !== fingerprint) throw accountingError('This payment key was already used for different details.',409);
      return {replayed:true,journalId:old.rows[0].journal_id};
    }
    if (['DRAFT','CANCELLED','PAID'].includes(d.status) || d.invoice_type==='CREDIT_NOTE') throw accountingError('Only issued unpaid invoices or received unpaid bills can receive payments.',409);
    if (d.currency !== 'SAR') throw accountingError('Foreign currency settlements require exchange-rate accounting and are not enabled.',409);
    const posting=await tx.execute(sql`select count(*)::int n,coalesce(sum(total_debit),0)::text amount from journal_entries
      where organization_id=${input.organizationId}::uuid and source_document_type=${input.kind==='INVOICE'?'INVOICE':'PURCHASE_BILL'}
      and source_document_id=${d.id}::uuid and status='POSTED'`);
    if(posting.rows[0].n!==1||moneyUnits(posting.rows[0].amount)!==moneyUnits(d.total_amount)) throw accountingError('The original document posting is missing, duplicated or inconsistent. An accountant must review it before payment.',409);
    const partyId = input.kind==='INVOICE' ? d.customer_id : d.supplier_id;
    const role = input.kind==='INVOICE' ? 'customer' : 'supplier';
    const party = await tx.execute(sql`select p.id from business_parties p join party_roles r on r.party_id=p.id and r.organization_id=p.organization_id
      where p.organization_id=${input.organizationId}::uuid and p.id=${partyId}::uuid and lower(p.status)='active' and lower(r.role)=${role}
      and (p.branch_id is null or p.branch_id=${d.branch_id}::uuid)`);
    if (!party.rows.length) throw accountingError('The document party must be active and have the correct customer/supplier role in this branch.',409);
    const bank = await tx.execute(sql`select a.id from accounts a left join bank_accounts b on b.account_id=a.id and b.organization_id=a.organization_id
      where a.organization_id=${input.organizationId}::uuid and a.code=${p.accountCode} and a.status='ACTIVE' and a.type='ASSET'
      and (b.id is not null and b.status='ACTIVE' and b.currency='SAR' and (b.branch_id is null or b.branch_id=${d.branch_id}::uuid)
        or b.id is null and a.code in ('10100','10200'))`);
    if (!bank.rows.length) throw accountingError('Select an active SAR cash/bank account belonging to this organization and branch.');
    const source = input.kind==='INVOICE' ? 'CUSTOMER_PAYMENT' : 'SUPPLIER_PAYMENT', control = input.kind==='INVOICE' ? '10300' : '20100';
    const side = input.kind==='INVOICE' ? sql`l.credit-l.debit` : sql`l.debit-l.credit`;
    const paid = await tx.execute(sql`select coalesce(sum(${side}),0)::text as total from journal_entries j
      join journal_entry_lines l on l.journal_entry_id=j.id join accounts a on a.id=l.account_id
      where j.organization_id=${input.organizationId}::uuid and j.source_document_type=${source} and j.source_document_id=${d.id}::uuid
      and j.status='POSTED' and a.organization_id=j.organization_id and a.code=${control}`);
    const credits = input.kind==='INVOICE' ? await tx.execute(sql`select coalesce(sum(total_amount),0)::text as total from invoices
      where organization_id=${input.organizationId}::uuid and original_invoice_id=${d.id}::uuid and invoice_type='CREDIT_NOTE' and status not in ('DRAFT','CANCELLED')`) : {rows:[{total:'0.00'}]};
    const netDue=moneyUnits(d.total_amount)-moneyUnits(credits.rows[0].total), paidBefore=moneyUnits(paid.rows[0].total), amount=moneyUnits(p.amount);
    if (amount>netDue-paidBefore) throw accountingError(`Payment exceeds outstanding balance ${moneyText(netDue-paidBefore)} SAR.`);
    const number=d.invoice_number||d.bill_number;
    const entry=await postJournalEntry({organizationId:input.organizationId,branchId:d.branch_id,sourceDocumentType:source,sourceDocumentId:d.id,actorId:input.actorId,
      referenceNumber:p.reference||number,description:`${source} ${number}`,entryDate:p.paymentDate?new Date(p.paymentDate):new Date(),partyId,statementCurrency:d.currency,
      lines:input.kind==='INVOICE' ? [{accountCode:p.accountCode,debit:p.amount},{accountCode:control,credit:p.amount}]
        : [{accountCode:control,debit:p.amount},{accountCode:p.accountCode,credit:p.amount}]},tx);
    await tx.execute(sql`insert into accounting_payment_requests(organization_id,branch_id,idempotency_key,fingerprint,document_kind,document_id,journal_id,amount,actor_id)
      values(${input.organizationId}::uuid,${d.branch_id}::uuid,${p.key}::uuid,${fingerprint},${input.kind},${d.id}::uuid,${entry.id}::uuid,${p.amount},${input.actorId}::uuid)`);
    const status=paidBefore+amount===netDue?'PAID':'PARTIALLY_PAID';
    await tx.execute(sql`update ${table} set status=${status},updated_at=now() where id=${d.id}::uuid`);
    return {replayed:false,journalId:entry.id,status};
  });
}
