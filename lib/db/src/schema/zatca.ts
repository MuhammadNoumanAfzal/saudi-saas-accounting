import { relations } from "drizzle-orm";
import {
  index,
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { organizationsTable, usersTable } from "./foundation";
import { invoicesTable } from "./invoices";

export const zatcaCredentialsTable = pgTable(
  "zatca_credentials",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    environment: text("environment").notNull().default("simulation"),
    credentialType: text("credential_type").notNull().default("compliance"),
    status: text("status").notNull().default("ACTIVE"),
    vatNumber: text("vat_number"),
    companyName: text("company_name"),
    requestId: text("request_id"),
    binarySecurityTokenEncrypted: text("binary_security_token_encrypted"),
    secretEncrypted: text("secret_encrypted"),
    certificateEncrypted: text("certificate_encrypted"),
    privateKeyRef: text("private_key_ref"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdByUserId: uuid("created_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("zatca_credentials_org_env_type_idx").on(table.organizationId, table.environment, table.credentialType),
    index("zatca_credentials_org_status_idx").on(table.organizationId, table.status),
  ],
);

export const zatcaSubmissionLogsTable = pgTable(
  "zatca_submission_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id").references(() => invoicesTable.id, { onDelete: "set null" }),
    environment: text("environment").notNull(),
    submissionType: text("submission_type").notNull(),
    endpoint: text("endpoint").notNull(),
    status: text("status").notNull().default("PENDING"),
    zatcaStatus: text("zatca_status"),
    uuid: text("uuid"),
    invoiceHash: text("invoice_hash"),
    queueItemId: uuid("queue_item_id"),
    requestPayload: jsonb("request_payload").$type<Record<string, unknown>>(),
    responsePayload: jsonb("response_payload").$type<Record<string, unknown>>(),
    errorMessage: text("error_message"),
    httpStatus: text("http_status"),
    retryCount: integer("retry_count").notNull().default(0),
    submittedByUserId: uuid("submitted_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("zatca_submission_logs_org_submitted_idx").on(table.organizationId, table.submittedAt),
    index("zatca_submission_logs_invoice_idx").on(table.invoiceId),
    index("zatca_submission_logs_status_idx").on(table.status),
  ],
);

// Composite ownership constraints, history guards and checks are defined in the additive SQL migration.
export const zatcaSubmissionJobsTable=pgTable('zatca_submission_jobs',{
 id:uuid('id').defaultRandom().primaryKey(),organizationId:uuid('organization_id').notNull(),branchId:uuid('branch_id'),
 environment:text('environment').notNull(),mode:text('mode').notNull().default('BULK'),createdBy:uuid('created_by').notNull(),
 creationKey:uuid('creation_key').notNull(),creationHash:text('creation_hash').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[uniqueIndex('zatca_jobs_creation_idx').on(t.organizationId,t.creationKey),index('zatca_jobs_scope_idx').on(t.organizationId,t.branchId,t.environment,t.createdAt,t.id)]);
export const zatcaSubmissionItemsTable=pgTable('zatca_submission_items',{
 id:uuid('id').defaultRandom().primaryKey(),jobId:uuid('job_id').notNull(),organizationId:uuid('organization_id').notNull(),branchId:uuid('branch_id'),
 invoiceId:uuid('invoice_id').notNull(),environment:text('environment').notNull(),state:text('state').default('QUEUED').notNull(),
 submissionType:text('submission_type'),credentialId:uuid('credential_id'),certificateFingerprint:text('certificate_fingerprint'),sellerVat:text('seller_vat'),
 signedPayload:jsonb('signed_payload'),qrCode:text('qr_code'),clearedXml:text('cleared_xml'),responsePayload:jsonb('response_payload'),
 httpStatus:integer('http_status'),logId:uuid('log_id'),attempts:integer('attempts').default(0).notNull(),
 firstSentAt:timestamp('first_sent_at',{withTimezone:true}),leaseUntil:timestamp('lease_until',{withTimezone:true}),retryAt:timestamp('retry_at',{withTimezone:true}),
 leaseToken:uuid('lease_token'),lastError:text('last_error'),recoveryReason:text('recovery_reason'),recoveryActor:uuid('recovery_actor'),
 uncertainOutcome:boolean('uncertain_outcome').default(false).notNull(),
 updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[uniqueIndex('zatca_items_identity_idx').on(t.organizationId,t.invoiceId,t.environment),index('zatca_items_claim_idx').on(t.state,t.retryAt,t.updatedAt,t.id),index('zatca_items_job_idx').on(t.organizationId,t.jobId,t.id)]);
export const zatcaRateGatesTable=pgTable('zatca_rate_gates',{
 organizationId:uuid('organization_id').notNull(),environment:text('environment').notNull(),nextAllowedAt:timestamp('next_allowed_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[uniqueIndex('zatca_rate_identity_idx').on(t.organizationId,t.environment)]);

export const zatcaCredentialsRelations = relations(zatcaCredentialsTable, ({ one }) => ({
  organization: one(organizationsTable, {
    fields: [zatcaCredentialsTable.organizationId],
    references: [organizationsTable.id],
  }),
  createdBy: one(usersTable, {
    fields: [zatcaCredentialsTable.createdByUserId],
    references: [usersTable.id],
  }),
}));

export const zatcaSubmissionLogsRelations = relations(zatcaSubmissionLogsTable, ({ one }) => ({
  organization: one(organizationsTable, {
    fields: [zatcaSubmissionLogsTable.organizationId],
    references: [organizationsTable.id],
  }),
  invoice: one(invoicesTable, {
    fields: [zatcaSubmissionLogsTable.invoiceId],
    references: [invoicesTable.id],
  }),
  submittedBy: one(usersTable, {
    fields: [zatcaSubmissionLogsTable.submittedByUserId],
    references: [usersTable.id],
  }),
}));

export type ZatcaCredential = typeof zatcaCredentialsTable.$inferSelect;
export type ZatcaSubmissionLog = typeof zatcaSubmissionLogsTable.$inferSelect;
