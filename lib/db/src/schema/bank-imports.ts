import { pgTable, uuid, varchar, integer, jsonb, timestamp, date, numeric, text, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { organizationsTable, organizationBranchesTable } from './foundation';
import { bankAccountsTable, journalEntryLinesTable } from './accounting';

export const bankImportBatchesTable = pgTable('bank_import_batches', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull().references(()=>organizationsTable.id,{onDelete:'restrict'}),
  branchId: uuid('branch_id').references(()=>organizationBranchesTable.id,{onDelete:'restrict'}),
  bankAccountId: uuid('bank_account_id').notNull().references(()=>bankAccountsTable.id,{onDelete:'restrict'}),
  filename: varchar('filename',{length:255}).notNull(), fileHash: varchar('file_hash',{length:64}).notNull(),
  status: varchar('status',{length:20}).notNull().default('PREVIEW'),
  revision: integer('revision').notNull().default(0),
  columns: jsonb('columns').notNull(), rawRows: jsonb('raw_rows').notNull(), mappedRows: jsonb('mapped_rows'), mapping: jsonb('mapping'),
  rowCount: integer('row_count').notNull(), importedCount: integer('imported_count').notNull().default(0), duplicateCount: integer('duplicate_count').notNull().default(0),
  createdBy: varchar('created_by',{length:100}).notNull(), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
  committedAt: timestamp('committed_at',{withTimezone:true}),
},t=>[index('bank_import_batches_scope_idx').on(t.organizationId,t.bankAccountId,t.branchId,t.createdAt)]);

export const bankStatementTransactionsTable = pgTable('bank_statement_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull().references(()=>organizationsTable.id,{onDelete:'restrict'}),
  branchId: uuid('branch_id').references(()=>organizationBranchesTable.id,{onDelete:'restrict'}),
  bankAccountId: uuid('bank_account_id').notNull().references(()=>bankAccountsTable.id,{onDelete:'restrict'}),
  batchId: uuid('batch_id').notNull().references(()=>bankImportBatchesTable.id,{onDelete:'restrict'}),
  rowNumber: integer('row_number').notNull(), transactionDate: date('transaction_date').notNull(),
  description: text('description').notNull(), reference: varchar('reference',{length:200}).notNull(),
  amount: numeric('amount',{precision:18,scale:2}).notNull(), fingerprint: varchar('fingerprint',{length:64}).notNull(),
  status: varchar('status',{length:20}).notNull().default('UNMATCHED'),
  matchedLineId: uuid('matched_line_id').references(()=>journalEntryLinesTable.id,{onDelete:'restrict'}),
  matchedAt: timestamp('matched_at',{withTimezone:true}), matchedBy: varchar('matched_by',{length:100}),
  createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex('bank_transactions_fingerprint_unique').on(t.bankAccountId,t.fingerprint),
  uniqueIndex('bank_transactions_line_unique').on(t.matchedLineId),
  index('bank_transactions_scope_status_date_idx').on(t.organizationId,t.bankAccountId,t.branchId,t.status,t.transactionDate,t.id)]);

export const bankStatementEventsTable = pgTable('bank_statement_events', {
  id: uuid('id').defaultRandom().primaryKey(), organizationId: uuid('organization_id').notNull().references(()=>organizationsTable.id),
  transactionId: uuid('transaction_id').notNull().references(()=>bankStatementTransactionsTable.id,{onDelete:'restrict'}),
  action: varchar('action',{length:30}).notNull(), lineId: uuid('line_id'), actorId: varchar('actor_id',{length:100}).notNull(),
  details: jsonb('details').notNull().default({}),
  createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('bank_statement_events_transaction_idx').on(t.organizationId,t.transactionId,t.createdAt)]);
