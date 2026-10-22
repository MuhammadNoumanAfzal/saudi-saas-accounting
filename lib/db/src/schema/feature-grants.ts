import { pgTable, uuid, text, boolean, timestamp, primaryKey, jsonb } from 'drizzle-orm/pg-core';
import { organizationsTable } from './foundation';
export const organizationFeatureGrantsTable = pgTable('organization_feature_grants', {
  organizationId:uuid('organization_id').notNull().references(()=>organizationsTable.id,{onDelete:'cascade'}),
  featureKey:text('feature_key').notNull(),
  enabled:boolean('enabled').notNull().default(true),
  source:text('source').notNull().default('grandfathered'),
  createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
}, table => [primaryKey({columns:[table.organizationId,table.featureKey]})]);
export const organizationPlanLegacyAccessTable = pgTable('organization_plan_legacy_access', {
  organizationId:uuid('organization_id').primaryKey().references(()=>organizationsTable.id,{onDelete:'cascade'}),
  moduleKeys:jsonb('module_keys').$type<string[]>().notNull().default([]),
});

