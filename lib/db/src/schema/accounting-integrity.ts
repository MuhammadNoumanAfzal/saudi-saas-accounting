import {pgTable,uuid,varchar,numeric,timestamp,index,uniqueIndex} from 'drizzle-orm/pg-core';
import {organizationsTable,organizationBranchesTable} from './foundation';
import {journalEntriesTable} from './accounting';

export const accountingPaymentRequestsTable=pgTable('accounting_payment_requests',{
 id:uuid('id').defaultRandom().primaryKey(),
 organizationId:uuid('organization_id').notNull().references(()=>organizationsTable.id,{onDelete:'restrict'}),
 branchId:uuid('branch_id').references(()=>organizationBranchesTable.id,{onDelete:'restrict'}),
 idempotencyKey:uuid('idempotency_key').notNull(),fingerprint:varchar('fingerprint',{length:64}).notNull(),
 documentKind:varchar('document_kind',{length:10}).notNull(),documentId:uuid('document_id').notNull(),
 journalId:uuid('journal_id').notNull().references(()=>journalEntriesTable.id,{onDelete:'restrict'}),
 amount:numeric('amount',{precision:18,scale:2}).notNull(),actorId:uuid('actor_id').notNull(),
 createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},table=>[
 uniqueIndex('accounting_payments_org_key_unique').on(table.organizationId,table.idempotencyKey),
 uniqueIndex('accounting_payments_journal_unique').on(table.journalId),
 index('accounting_payments_document_idx').on(table.organizationId,table.documentKind,table.documentId,table.createdAt),
]);
