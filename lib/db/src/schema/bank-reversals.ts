import {pgTable,uuid,text,varchar,date,timestamp,index,jsonb} from 'drizzle-orm/pg-core';
import {organizationsTable,organizationBranchesTable} from './foundation';
import {journalEntriesTable,journalEntryLinesTable} from './accounting';
import {bankStatementTransactionsTable} from './bank-imports';
export const bankAdjustmentPeriodLocksTable=pgTable('bank_adjustment_period_locks',{
 id:uuid('id').defaultRandom().primaryKey(),organizationId:uuid('organization_id').notNull().references(()=>organizationsTable.id),
 branchId:uuid('branch_id').references(()=>organizationBranchesTable.id),startDate:date('start_date').notNull(),endDate:date('end_date').notNull(),
 reason:text('reason').notNull(),actorId:varchar('actor_id',{length:100}).notNull(),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[index('bank_period_locks_scope_date_idx').on(t.organizationId,t.branchId,t.startDate,t.endDate)]);
export const bankAdjustmentReversalsTable=pgTable('bank_adjustment_reversals',{
 id:uuid('id').defaultRandom().primaryKey(),organizationId:uuid('organization_id').notNull().references(()=>organizationsTable.id),
 branchId:uuid('branch_id').references(()=>organizationBranchesTable.id),
 transactionId:uuid('transaction_id').notNull().references(()=>bankStatementTransactionsTable.id,{onDelete:'restrict'}),
 originalJournalId:uuid('original_journal_id').notNull().unique().references(()=>journalEntriesTable.id,{onDelete:'restrict'}),
 reversalJournalId:uuid('reversal_journal_id').notNull().unique().references(()=>journalEntriesTable.id,{onDelete:'restrict'}),
 originalBankLineId:uuid('original_bank_line_id').notNull().references(()=>journalEntryLinesTable.id,{onDelete:'restrict'}),
 reversalDate:date('reversal_date').notNull(),reason:text('reason').notNull(),actorId:varchar('actor_id',{length:100}).notNull(),
 createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[index('bank_reversals_transaction_idx').on(t.organizationId,t.transactionId,t.createdAt,t.id)]);

