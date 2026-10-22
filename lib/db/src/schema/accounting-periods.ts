import { pgTable,uuid,text,date,integer,bigint,jsonb,timestamp,index,primaryKey,uniqueIndex } from 'drizzle-orm/pg-core';
import {organizationsTable,organizationBranchesTable,usersTable} from './foundation';
export const accountingPeriodsTable=pgTable('accounting_periods',{
 id:uuid('id').defaultRandom().primaryKey(),organizationId:uuid('organization_id').notNull().references(()=>organizationsTable.id),
 branchId:uuid('branch_id').references(()=>organizationBranchesTable.id),name:text('name').notNull(),startDate:date('start_date').notNull(),endDate:date('end_date').notNull(),
 status:text('status').notNull().default('OPEN'),version:integer('version').notNull().default(1),lastReason:text('last_reason').notNull(),
 createdBy:uuid('created_by').notNull().references(()=>usersTable.id),reviewedBy:uuid('reviewed_by').references(()=>usersTable.id),reviewedAt:timestamp('reviewed_at',{withTimezone:true}),
 closedBy:uuid('closed_by').references(()=>usersTable.id),closedAt:timestamp('closed_at',{withTimezone:true}),
 createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[index('accounting_period_scope_dates_idx').on(t.organizationId,t.branchId,t.status,t.startDate,t.endDate)]);
export const accountingPeriodEventsTable=pgTable('accounting_period_events',{
 id:uuid('id').defaultRandom().primaryKey(),organizationId:uuid('organization_id').notNull(),branchId:uuid('branch_id'),
 periodId:uuid('period_id').notNull().references(()=>accountingPeriodsTable.id),action:text('action').notNull(),actorId:uuid('actor_id').notNull(),actorRole:text('actor_role').notNull(),
 reason:text('reason').notNull(),fromStatus:text('from_status'),toStatus:text('to_status').notNull(),version:integer('version').notNull(),
 createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[index('accounting_period_events_scope_idx').on(t.organizationId,t.periodId,t.createdAt,t.id),uniqueIndex('accounting_period_events_period_version_idx').on(t.periodId,t.version)]);
export const accountingDateOriginsTable=pgTable('accounting_date_origins',{
 sourceKind:text('source_kind').notNull(),sourceId:uuid('source_id').notNull(),organizationId:uuid('organization_id').notNull(),branchId:uuid('branch_id'),
 entryDate:date('entry_date').notNull(),postingDate:date('posting_date').notNull(),capturedAt:timestamp('captured_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[primaryKey({columns:[t.sourceKind,t.sourceId]})]);
export const accountingPeriodMutexTable=pgTable('accounting_period_mutex',{
 organizationId:uuid('organization_id').primaryKey(),revision:bigint('revision',{mode:'bigint'}).notNull().default(0n),
});
export const accountingPeriodRequestsTable=pgTable('accounting_period_requests',{
 organizationId:uuid('organization_id').notNull(),requestKey:uuid('request_key').notNull(),fingerprint:text('fingerprint').notNull(),
 result:jsonb('result').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[primaryKey({columns:[t.organizationId,t.requestKey]})]);
