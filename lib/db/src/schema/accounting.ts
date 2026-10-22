import { pgTable, uuid, varchar, numeric, text, timestamp, integer, boolean, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { organizationBranchesTable, organizationsTable } from './foundation';
import { businessPartiesTable } from './parties';

export const accountsTable = pgTable('accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id')
    .notNull()
    .references(() => organizationsTable.id, { onDelete: 'cascade' }),
  code: varchar('code', { length: 50 }).notNull(),
  nameEnglish: varchar('name_english', { length: 255 }).notNull(),
  nameArabic: varchar('name_arabic', { length: 255 }).notNull(),
  type: varchar('type', { length: 30 }).notNull(), // ASSET, LIABILITY, EQUITY, REVENUE, EXPENSE
  subtype: varchar('subtype', { length: 50 }).notNull().default('OTHER'),
  parentAccountId: uuid('parent_account_id'),
  isSystemAccount: boolean('is_system_account').notNull().default(false),
  isControlAccount: boolean('is_control_account').notNull().default(false),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});


export const bankAccountsTable = pgTable('bank_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id')
    .notNull()
    .references(() => organizationsTable.id, { onDelete: 'cascade' }),
  branchId: uuid('branch_id').references(() => organizationBranchesTable.id, { onDelete: 'set null' }),
  accountId: uuid('account_id')
    .notNull()
    .references(() => accountsTable.id, { onDelete: 'restrict' }),
  accountCode: varchar('account_code', { length: 50 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  bankName: varchar('bank_name', { length: 255 }),
  iban: varchar('iban', { length: 34 }),
  accountNumber: varchar('account_number', { length: 100 }),
  accountType: varchar('account_type', { length: 20 }).notNull().default('BANK'), // CASH, BANK
  currency: varchar('currency', { length: 3 }).notNull().default('SAR'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  organizationIdx: index('bank_accounts_organization_idx').on(table.organizationId),
  accountIdx: index('bank_accounts_account_idx').on(table.accountId),
  organizationCodeUnique: uniqueIndex('bank_accounts_organization_code_unique').on(table.organizationId, table.accountCode),
}));
export const journalEntriesTable = pgTable('journal_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id')
    .notNull()
    .references(() => organizationsTable.id, { onDelete: 'cascade' }),
  branchId: uuid('branch_id').references(() => organizationBranchesTable.id, { onDelete: 'set null' }),
  entryNumber: varchar('entry_number', { length: 50 }).notNull(),
  entryDate: timestamp('entry_date', { withTimezone: true }).notNull(),
  postingDate: timestamp('posting_date', { withTimezone: true }).notNull(),
  referenceNumber: varchar('reference_number', { length: 100 }),
  sourceDocumentType: varchar('source_document_type', { length: 50 }).notNull().default('MANUAL_JOURNAL'), // INVOICE, PURCHASE_BILL, EXPENSE, MANUAL_JOURNAL
  sourceDocumentId: uuid('source_document_id'),
  description: text('description').notNull(),
  createdByUserId: uuid('created_by_user_id'),
  descriptionAr: text('description_ar'),
  status: varchar('status', { length: 20 }).notNull().default('POSTED'), // DRAFT, POSTED, REVERSED, CANCELLED
  totalDebit: numeric('total_debit', { precision: 18, scale: 2 }).notNull().default('0.00'),
  totalCredit: numeric('total_credit', { precision: 18, scale: 2 }).notNull().default('0.00'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  organizationIdx: index('journal_entries_organization_idx').on(table.organizationId),
  entryDateIdx: index('journal_entries_entry_date_idx').on(table.entryDate),
  sourceDocumentIdx: index('journal_entries_source_document_idx').on(table.sourceDocumentType, table.sourceDocumentId),
  orgBranchStatusDateIdx: index('journal_entries_org_branch_status_date_idx').on(table.organizationId, table.branchId, table.status, table.entryDate, table.id),
  orgSourceStatusIdx: index('journal_entries_org_source_status_idx').on(table.organizationId, table.sourceDocumentType, table.sourceDocumentId, table.status),
  orgStatusDateIdx: index('journal_entries_org_status_date_id_idx').on(table.organizationId, table.status, table.entryDate, table.id),
}));

export const journalEntryLinesTable = pgTable('journal_entry_lines', {
  id: uuid('id').defaultRandom().primaryKey(),
  partyId: uuid('party_id').references(() => businessPartiesTable.id, { onDelete: 'restrict' }),
  statementCurrency: varchar('statement_currency', { length: 10 }).notNull().default('SAR'),
  journalEntryId: uuid('journal_entry_id')
    .notNull()
    .references(() => journalEntriesTable.id, { onDelete: 'cascade' }),
  accountId: uuid('account_id')
    .notNull()
    .references(() => accountsTable.id, { onDelete: 'restrict' }),
  description: text('description'),
  debit: numeric('debit', { precision: 18, scale: 2 }).notNull().default('0.00'),
  credit: numeric('credit', { precision: 18, scale: 2 }).notNull().default('0.00'),
  sortOrder: integer('sort_order').notNull().default(0),
  reconciledAt: timestamp('reconciled_at', { withTimezone: true }),
  reconciledByUserId: varchar('reconciled_by_user_id', { length: 100 }),
  reconciliationNote: text('reconciliation_note'),
}, (table) => ({
  journalEntryIdx: index('journal_entry_lines_journal_entry_idx').on(table.journalEntryId),
  accountIdx: index('journal_entry_lines_account_idx').on(table.accountId),
  accountCurrencyEntryIdx: index('journal_lines_account_currency_entry_idx').on(table.accountId, table.statementCurrency, table.journalEntryId),
  partyAccountIdx: index('journal_lines_party_account_idx').on(table.partyId, table.accountId, table.journalEntryId),
  reconciledAtIdx: index('journal_entry_lines_reconciled_at_idx').on(table.reconciledAt),
}));

export const accountingSequenceCountersTable = pgTable('accounting_sequence_counters', {
  organizationId: uuid('organization_id')
    .primaryKey()
    .references(() => organizationsTable.id, { onDelete: 'cascade' }),
  lastSequence: integer('last_sequence').notNull().default(0),
});

export const accountsRelations = relations(accountsTable, ({ one, many }) => ({
  organization: one(organizationsTable, {
    fields: [accountsTable.organizationId],
    references: [organizationsTable.id],
  }),
  parentAccount: one(accountsTable, {
    fields: [accountsTable.parentAccountId],
    references: [accountsTable.id],
  }),
  journalLines: many(journalEntryLinesTable),
}));


export const bankAccountsRelations = relations(bankAccountsTable, ({ one }) => ({
  organization: one(organizationsTable, {
    fields: [bankAccountsTable.organizationId],
    references: [organizationsTable.id],
  }),
  account: one(accountsTable, {
    fields: [bankAccountsTable.accountId],
    references: [accountsTable.id],
  }),
}));
export const journalEntriesRelations = relations(journalEntriesTable, ({ one, many }) => ({
  organization: one(organizationsTable, {
    fields: [journalEntriesTable.organizationId],
    references: [organizationsTable.id],
  }),
  lines: many(journalEntryLinesTable),
}));

export const journalEntryLinesRelations = relations(journalEntryLinesTable, ({ one }) => ({
  entry: one(journalEntriesTable, {
    fields: [journalEntryLinesTable.journalEntryId],
    references: [journalEntriesTable.id],
  }),
  account: one(accountsTable, {
    fields: [journalEntryLinesTable.accountId],
    references: [accountsTable.id],
  }),
}));
