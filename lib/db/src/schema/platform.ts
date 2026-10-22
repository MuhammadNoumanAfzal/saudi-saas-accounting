import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { organizationsTable, usersTable } from "./foundation";

export const platformAdminUsersTable = pgTable(
  "platform_admin_users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => usersTable.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").notNull().default("admin"),
    status: text("status").notNull().default("ACTIVE"),
    createdByUserId: uuid("created_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("platform_admin_users_email_idx").on(table.email),
    index("platform_admin_users_status_idx").on(table.status),
  ],
);

export const subscriptionPlansTable = pgTable(
  "subscription_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    currency: text("currency").notNull().default("SAR"),
    monthlyPrice: numeric("monthly_price", { precision: 12, scale: 2 }).notNull().default("0.00"),
    annualPrice: numeric("annual_price", { precision: 12, scale: 2 }).notNull().default("0.00"),
    includedModules: jsonb("included_modules").$type<string[]>().notNull().default([]),
    limits: jsonb("limits").$type<Record<string, unknown>>().notNull().default({}),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("subscription_plans_key_idx").on(table.key),
    index("subscription_plans_active_sort_idx").on(table.isActive, table.sortOrder),
  ],
);

export const organizationSubscriptionsTable = pgTable(
  "organization_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    planKey: text("plan_key").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    billingStatus: text("billing_status").notNull().default("MANUAL"),
    billingProvider: text("billing_provider"),
    providerCustomerId: text("provider_customer_id"),
    providerSubscriptionId: text("provider_subscription_id"),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("organization_subscriptions_org_idx").on(table.organizationId),
    index("organization_subscriptions_plan_status_idx").on(table.planKey, table.status),
  ],
);

export const platformAuditLogsTable = pgTable(
  "platform_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    actorEmail: text("actor_email"),
    organizationId: uuid("organization_id").references(() => organizationsTable.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    previousValues: jsonb("previous_values"),
    newValues: jsonb("new_values"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("platform_audit_logs_created_at_idx").on(table.createdAt),
    index("platform_audit_logs_org_created_at_idx").on(table.organizationId, table.createdAt),
    index("platform_audit_logs_actor_created_at_idx").on(table.actorUserId, table.createdAt),
  ],
);

export const platformAdminUsersRelations = relations(platformAdminUsersTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [platformAdminUsersTable.userId],
    references: [usersTable.id],
  }),
  createdBy: one(usersTable, {
    fields: [platformAdminUsersTable.createdByUserId],
    references: [usersTable.id],
  }),
}));

export const organizationSubscriptionsRelations = relations(organizationSubscriptionsTable, ({ one }) => ({
  organization: one(organizationsTable, {
    fields: [organizationSubscriptionsTable.organizationId],
    references: [organizationsTable.id],
  }),
}));

export type PlatformAdminUser = typeof platformAdminUsersTable.$inferSelect;
export type SubscriptionPlan = typeof subscriptionPlansTable.$inferSelect;
export type OrganizationSubscription = typeof organizationSubscriptionsTable.$inferSelect;
export type PlatformAuditLog = typeof platformAuditLogsTable.$inferSelect;
