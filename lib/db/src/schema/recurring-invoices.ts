import {pgTable,uuid,varchar,date,integer,jsonb,timestamp,index,uniqueIndex} from 'drizzle-orm/pg-core';
import {organizationsTable,organizationBranchesTable,usersTable} from './foundation';
import {businessPartiesTable} from './parties';
import {invoicesTable} from './invoices';
export const recurringInvoiceSchedulesTable=pgTable('recurring_invoice_schedules',{
 id:uuid('id').defaultRandom().primaryKey(),organizationId:uuid('organization_id').notNull().references(()=>organizationsTable.id),
 branchId:uuid('branch_id').references(()=>organizationBranchesTable.id),customerId:uuid('customer_id').notNull().references(()=>businessPartiesTable.id,{onDelete:'restrict'}),
 createdBy:uuid('created_by').notNull().references(()=>usersTable.id,{onDelete:'restrict'}),title:varchar('title',{length:150}).notNull(),frequency:varchar('frequency',{length:12}).notNull(),
 startDate:date('start_date').notNull(),endDate:date('end_date'),timezone:varchar('timezone',{length:32}).notNull().default('Asia/Riyadh'),nextRun:date('next_run'),occurrenceIndex:integer('occurrence_index').notNull().default(0),
 status:varchar('status',{length:12}).notNull().default('ACTIVE'),template:jsonb('template').notNull(),retryAt:timestamp('retry_at',{withTimezone:true}),
 creationKey:uuid('creation_key').notNull(),creationHash:varchar('creation_hash',{length:64}).notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex('recurring_schedule_creation_idx').on(t.organizationId,t.creationKey),index('recurring_schedule_scope_idx').on(t.organizationId,t.branchId,t.status,t.createdAt,t.id)]);
export const recurringInvoiceRunsTable=pgTable('recurring_invoice_runs',{
 id:uuid('id').defaultRandom().primaryKey(),scheduleId:uuid('schedule_id').notNull().references(()=>recurringInvoiceSchedulesTable.id,{onDelete:'restrict'}),organizationId:uuid('organization_id').notNull().references(()=>organizationsTable.id),
 scheduledDate:date('scheduled_date').notNull(),status:varchar('status',{length:12}).notNull(),invoiceId:uuid('invoice_id').references(()=>invoicesTable.id,{onDelete:'restrict'}),attempts:integer('attempts').notNull().default(1),errorMessage:varchar('error_message',{length:500}),executedAt:timestamp('executed_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex('recurring_run_key_idx').on(t.scheduleId,t.scheduledDate),uniqueIndex('recurring_run_invoice_idx').on(t.invoiceId),index('recurring_runs_scope_idx').on(t.organizationId,t.scheduleId,t.scheduledDate,t.id)]);
export const recurringInvoiceEventsTable=pgTable('recurring_invoice_events',{
 id:uuid('id').defaultRandom().primaryKey(),scheduleId:uuid('schedule_id').notNull().references(()=>recurringInvoiceSchedulesTable.id,{onDelete:'restrict'}),organizationId:uuid('organization_id').notNull().references(()=>organizationsTable.id),action:varchar('action',{length:20}).notNull(),actorId:uuid('actor_id').notNull().references(()=>usersTable.id),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('recurring_events_scope_idx').on(t.organizationId,t.scheduleId,t.createdAt,t.id)]);
