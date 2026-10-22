import {pgTable,uuid,varchar,text,timestamp,date,numeric,boolean,jsonb,index,uniqueIndex} from 'drizzle-orm/pg-core';
import {organizationsTable,organizationBranchesTable} from './foundation';
import {bankAccountsTable,journalEntriesTable,journalEntryLinesTable} from './accounting';
import {bankStatementTransactionsTable} from './bank-imports';
export const bankMatchingGroupsTable=pgTable('bank_matching_groups',{
 id:uuid('id').defaultRandom().primaryKey(),organizationId:uuid('organization_id').notNull().references(()=>organizationsTable.id,{onDelete:'restrict'}),
 bankAccountId:uuid('bank_account_id').notNull().references(()=>bankAccountsTable.id,{onDelete:'restrict'}),branchId:uuid('branch_id').references(()=>organizationBranchesTable.id,{onDelete:'restrict'}),
 requestKey:uuid('request_key').notNull(),requestHash:varchar('request_hash',{length:64}).notNull(),reason:text('reason').notNull(),actorId:varchar('actor_id',{length:100}).notNull(),
 createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),feeJournalId:uuid('fee_journal_id').references(()=>journalEntriesTable.id,{onDelete:'restrict'}),feeDetails:jsonb('fee_details'),
 reversedAt:timestamp('reversed_at',{withTimezone:true}),reversedBy:varchar('reversed_by',{length:100}),reversalReason:text('reversal_reason'),reversalDate:date('reversal_date'),
 reversalJournalId:uuid('reversal_journal_id').references(()=>journalEntriesTable.id,{onDelete:'restrict'}),
},t=>({scope:index('bank_matching_groups_scope_idx').on(t.organizationId,t.bankAccountId,t.branchId,t.createdAt,t.id),request:uniqueIndex('bank_matching_groups_request_idx').on(t.organizationId,t.requestKey)}));
export const bankMatchingAllocationsTable=pgTable('bank_matching_allocations',{
 id:uuid('id').defaultRandom().primaryKey(),groupId:uuid('group_id').notNull().references(()=>bankMatchingGroupsTable.id,{onDelete:'restrict'}),
 transactionId:uuid('transaction_id').references(()=>bankStatementTransactionsTable.id,{onDelete:'restrict'}),lineId:uuid('line_id').references(()=>journalEntryLinesTable.id,{onDelete:'restrict'}),
 amount:numeric('amount',{precision:18,scale:2}).notNull(),active:boolean('active').notNull().default(true),
},t=>({transaction:index('bank_matching_allocations_transaction_idx').on(t.transactionId,t.groupId),line:index('bank_matching_allocations_line_idx').on(t.lineId,t.groupId),
 transactionUnique:uniqueIndex('bank_matching_allocations_group_transaction_idx').on(t.groupId,t.transactionId),lineUnique:uniqueIndex('bank_matching_allocations_group_line_idx').on(t.groupId,t.lineId)}));
