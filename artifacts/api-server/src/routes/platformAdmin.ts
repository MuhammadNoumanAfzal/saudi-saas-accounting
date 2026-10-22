import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
import {clerkClient} from '@clerk/express';
import { MODULE_REGISTRY, type ModuleKey } from "@workspace/platform-core";
import {
  db,
  organizationMembershipsTable,
  organizationModulesTable,
  organizationSubscriptionsTable,
  organizationsTable,
  platformAdminUsersTable,
  platformAuditLogsTable,
  subscriptionPlansTable,
  usersTable,
} from "@workspace/db";
import { getOrCreateLocalUser, requireAuthentication } from "../middlewares/auth";
import { modulesForPlan } from "../lib/moduleEntitlements";

const router: IRouter = Router();
router.use("/platform-admin", requireAuthentication);

const PLAN_KEYS = new Set(["starter", "plus", "premium", "professional", "enterprise"]);
const DEFAULT_PLANS = [
  {key:'plus',name:'Plus',description:'Banking and enhanced statements.',monthlyPrice:'0.00',annualPrice:'0.00',includedModules:modulesForPlan('plus'),limits:{},sortOrder:20},
  {key:'premium',name:'Premium',description:'Advanced accounting features.',monthlyPrice:'0.00',annualPrice:'0.00',includedModules:modulesForPlan('premium'),limits:{},sortOrder:30},
  {
    key: "starter",
    name: "Starter",
    description: "Core workspace for new Saudi accounting tenants.",
    monthlyPrice: "0.00",
    annualPrice: "0.00",
    includedModules: modulesForPlan("starter"),
    limits: { users: 2, branches: 1, invoicesPerMonth: 100 },
    sortOrder: 10,
  },
  {
    key: "professional",
    name: "Professional",
    description: "Sales, purchases, accounting, reports, and ZATCA-ready operations.",
    monthlyPrice: "299.00",
    annualPrice: "2990.00",
    includedModules: modulesForPlan("professional"),
    limits: { users: 10, branches: 3, invoicesPerMonth: 1000 },
    sortOrder: 20,
  },
  {
    key: "enterprise",
    name: "Enterprise",
    description: "Full suite with advanced modules and multi-branch operations.",
    monthlyPrice: "799.00",
    annualPrice: "7990.00",
    includedModules: modulesForPlan("enterprise"),
    limits: { users: 50, branches: 25, invoicesPerMonth: 10000 },
    sortOrder: 30,
  },
];

function platformAdminEmails() {
  return (process.env.PLATFORM_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function requestMeta(req: any) {
  return {
    ipAddress: String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || ""),
    userAgent: String(req.headers["user-agent"] || ""),
  };
}

async function writePlatformAuditLog(req: any, input: {
  actor: typeof usersTable.$inferSelect;
  organizationId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  previousValues?: unknown;
  newValues?: unknown;
}) {
  await db.insert(platformAuditLogsTable).values({
    actorUserId: input.actor.id,
    actorEmail: input.actor.email,
    organizationId: input.organizationId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    previousValues: input.previousValues,
    newValues: input.newValues,
    ...requestMeta(req),
  });
}

async function ensureDefaultPlans() {
  for (const plan of DEFAULT_PLANS) {
    await db.insert(subscriptionPlansTable).values({
      key: plan.key,
      name: plan.name,
      description: plan.description,
      monthlyPrice: plan.monthlyPrice,
      annualPrice: plan.annualPrice,
      includedModules: plan.includedModules,
      limits: plan.limits,
      sortOrder: plan.sortOrder,
      isActive: true,
      updatedAt: new Date(),
    }).onConflictDoNothing();
  }
}

async function requirePlatformAdmin(req: any, res: any) {
  const user = await getOrCreateLocalUser(req);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }

  let normalizedEmail:string;
  try{
    const profile=await clerkClient.users.getUser(user.clerkUserId),email=profile.primaryEmailAddress;
    if(!email||email.verification?.status!=='verified'){res.status(403).json({error:'Verified platform administrator identity required'});return null;}
    normalizedEmail=email.emailAddress.toLowerCase();
  }catch{res.status(503).json({error:'Platform identity could not be verified'});return null;}
  if (platformAdminEmails().includes(normalizedEmail)) {
    await db.insert(platformAdminUsersTable).values({
      userId: user.id,
      email: normalizedEmail,
      role: "owner",
      status: "ACTIVE",
      updatedAt: new Date(),
    }).onConflictDoNothing({target:platformAdminUsersTable.email});
  }

  const [admin] = await db
    .select()
    .from(platformAdminUsersTable)
    .where(eq(platformAdminUsersTable.email, normalizedEmail))
    .limit(1);
  if (!admin || admin.status !== "ACTIVE" || admin.userId && admin.userId!==user.id) {
    res.status(403).json({ error: "Platform admin access required" });
    return null;
  }
  if (!admin.userId) {
    await db.update(platformAdminUsersTable).set({ userId: user.id, updatedAt: new Date() }).where(eq(platformAdminUsersTable.id, admin.id));
  }
  return user;
}

async function moduleRowsForOrganization(organizationId: string) {
  const entitlements = await db
    .select()
    .from(organizationModulesTable)
    .where(eq(organizationModulesTable.organizationId, organizationId));
  const byKey = new Map(entitlements.map((item) => [item.moduleKey, item]));
  return MODULE_REGISTRY.map((module) => {
    const entitlement = byKey.get(module.key);
    return {
      module,
      enabled: entitlement?.enabled ?? false,
      planKey: entitlement?.planKey ?? null,
      activatedAt: entitlement?.activatedAt?.toISOString() ?? null,
      deactivatedAt: entitlement?.deactivatedAt?.toISOString() ?? null,
      trialEndsAt: entitlement?.trialEndsAt?.toISOString() ?? null,
      suspendedAt: entitlement?.suspendedAt?.toISOString() ?? null,
    };
  });
}

async function subscriptionForOrganization(organizationId: string) {
  const [subscription] = await db
    .select()
    .from(organizationSubscriptionsTable)
    .where(eq(organizationSubscriptionsTable.organizationId, organizationId))
    .limit(1);
  return subscription ?? null;
}

router.get("/platform-admin/me", async (req, res): Promise<void> => {
  const user = await requirePlatformAdmin(req, res);
  if (!user) return;
  await ensureDefaultPlans();
  await writePlatformAuditLog(req, { actor: user, action: "platform.me.view", entityType: "platform_admin_user", entityId: user.id });
  res.json({ user: { id: user.id, email: user.email, displayName: user.displayName }, isPlatformAdmin: true });
});

router.get("/platform-admin/plans", async (req, res): Promise<void> => {
  const user = await requirePlatformAdmin(req, res);
  if (!user) return;
  await ensureDefaultPlans();
  const plans = await db.select().from(subscriptionPlansTable).orderBy(subscriptionPlansTable.sortOrder);
  await writePlatformAuditLog(req, { actor: user, action: "platform.plans.list", entityType: "subscription_plan" });
  res.json({ plans });
});

router.get("/platform-admin/organizations", async (req, res): Promise<void> => {
  const user = await requirePlatformAdmin(req, res);
  if (!user) return;
  await ensureDefaultPlans();

  const rows = await db
    .select({
      organization: organizationsTable,
      subscription: organizationSubscriptionsTable,
      memberCount: sql<number>`count(distinct ${organizationMembershipsTable.id})`,
      enabledModules: sql<number>`count(distinct ${organizationModulesTable.id}) filter (where ${organizationModulesTable.enabled} = true)`,
    })
    .from(organizationsTable)
    .leftJoin(organizationSubscriptionsTable, eq(organizationSubscriptionsTable.organizationId, organizationsTable.id))
    .leftJoin(organizationMembershipsTable, eq(organizationMembershipsTable.organizationId, organizationsTable.id))
    .leftJoin(organizationModulesTable, eq(organizationModulesTable.organizationId, organizationsTable.id))
    .groupBy(organizationsTable.id, organizationSubscriptionsTable.id)
    .orderBy(desc(organizationsTable.createdAt));

  await writePlatformAuditLog(req, { actor: user, action: "platform.organizations.list", entityType: "organization" });
  res.json({
    organizations: rows.map((row) => ({
      ...row.organization,
      createdAt: row.organization.createdAt.toISOString(),
      updatedAt: row.organization.updatedAt.toISOString(),
      memberCount: Number(row.memberCount || 0),
      enabledModules: Number(row.enabledModules || 0),
      subscription: row.subscription ? {
        ...row.subscription,
        createdAt: row.subscription.createdAt.toISOString(),
        updatedAt: row.subscription.updatedAt.toISOString(),
        currentPeriodStart: row.subscription.currentPeriodStart?.toISOString() ?? null,
        currentPeriodEnd: row.subscription.currentPeriodEnd?.toISOString() ?? null,
        trialEndsAt: row.subscription.trialEndsAt?.toISOString() ?? null,
        suspendedAt: row.subscription.suspendedAt?.toISOString() ?? null,
        cancelledAt: row.subscription.cancelledAt?.toISOString() ?? null,
      } : null,
    })),
  });
});

router.get("/platform-admin/organizations/:organizationId", async (req, res): Promise<void> => {
  const user = await requirePlatformAdmin(req, res);
  if (!user) return;
  const organizationId = String(req.params.organizationId || "");

  const [organization] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, organizationId)).limit(1);
  if (!organization) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }

  const members = await db
    .select({ membership: organizationMembershipsTable, user: usersTable })
    .from(organizationMembershipsTable)
    .innerJoin(usersTable, eq(usersTable.id, organizationMembershipsTable.userId))
    .where(eq(organizationMembershipsTable.organizationId, organizationId))
    .orderBy(desc(organizationMembershipsTable.createdAt));

  const subscription = await subscriptionForOrganization(organizationId);
  await writePlatformAuditLog(req, { actor: user, organizationId, action: "platform.organization.view", entityType: "organization", entityId: organizationId });
  res.json({
    organization: {
      ...organization,
      createdAt: organization.createdAt.toISOString(),
      updatedAt: organization.updatedAt.toISOString(),
    },
    subscription,
    modules: await moduleRowsForOrganization(organizationId),
    members: members.map((row) => ({
      id: row.membership.id,
      role: row.membership.role,
      status: row.membership.status,
      branchId: row.membership.branchId,
      createdAt: row.membership.createdAt.toISOString(),
      user: { id: row.user.id, email: row.user.email, displayName: row.user.displayName },
    })),
  });
});

router.patch("/platform-admin/organizations/:organizationId/modules/:moduleKey", async (req, res): Promise<void> => {
  const user = await requirePlatformAdmin(req, res);
  if (!user) return;
  const organizationId = String(req.params.organizationId || "");
  const moduleKey = String(req.params.moduleKey || "") as ModuleKey;
  const moduleDef = MODULE_REGISTRY.find((module) => module.key === moduleKey);
  const enabled = Boolean(req.body?.enabled);
  const planKey = typeof req.body?.planKey === "string" ? req.body.planKey : "manual";

  if (!moduleDef || !moduleDef.availableForActivation) {
    res.status(400).json({ error: "Module is not available for activation" });
    return;
  }

  const [organization] = await db.select({ id: organizationsTable.id }).from(organizationsTable).where(eq(organizationsTable.id, organizationId)).limit(1);
  if (!organization) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }

  const [previous] = await db.select().from(organizationModulesTable).where(sql`${organizationModulesTable.organizationId} = ${organizationId} and ${organizationModulesTable.moduleKey} = ${moduleKey}`).limit(1);
  const now = new Date();
  await db.insert(organizationModulesTable).values({
    organizationId,
    moduleKey,
    enabled,
    planKey,
    activatedAt: enabled ? now : null,
    deactivatedAt: enabled ? null : now,
    suspendedAt: null,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: [organizationModulesTable.organizationId, organizationModulesTable.moduleKey],
    set: {
      enabled,
      planKey,
      activatedAt: enabled ? now : null,
      deactivatedAt: enabled ? null : now,
      suspendedAt: null,
      updatedAt: now,
    },
  });

  await writePlatformAuditLog(req, {
    actor: user,
    organizationId,
    action: enabled ? "platform.module.enabled" : "platform.module.disabled",
    entityType: "organization_module",
    entityId: moduleKey,
    previousValues: previous ?? null,
    newValues: { moduleKey, enabled, planKey },
  });

  res.json({ module: moduleDef, enabled, planKey, activatedAt: enabled ? now.toISOString() : null });
});

router.patch("/platform-admin/organizations/:organizationId/plan", async (req, res): Promise<void> => {
  const user = await requirePlatformAdmin(req, res);
  if (!user) return;
  await ensureDefaultPlans();
  const organizationId = String(req.params.organizationId || "");
  const planKey = String(req.body?.planKey || "starter");
  const billingStatus = String(req.body?.billingStatus || "MANUAL");
  if (!PLAN_KEYS.has(planKey)) {
    res.status(400).json({ error: "Invalid plan" });
    return;
  }

  const [organization] = await db.select({ id: organizationsTable.id }).from(organizationsTable).where(eq(organizationsTable.id, organizationId)).limit(1);
  if (!organization) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }

  const previousSubscription = await subscriptionForOrganization(organizationId);
  const enabledKeys = new Set(modulesForPlan(planKey));
  const now = new Date();
  await db.transaction(async tx => {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}), 7)`);
  await tx.insert(organizationSubscriptionsTable).values({
    organizationId,
    planKey,
    status: "ACTIVE",
    billingStatus,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: organizationSubscriptionsTable.organizationId,
    set: { planKey, status: "ACTIVE", billingStatus, suspendedAt: null, cancelledAt: null, updatedAt: now },
  });

  for (const moduleDef of MODULE_REGISTRY) {
    if (!moduleDef.availableForActivation) continue;
    const enabled = enabledKeys.has(moduleDef.key);
    await tx.insert(organizationModulesTable).values({
      organizationId,
      moduleKey: moduleDef.key,
      enabled,
      planKey,
      activatedAt: enabled ? now : null,
      deactivatedAt: enabled ? null : now,
      suspendedAt: null,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: [organizationModulesTable.organizationId, organizationModulesTable.moduleKey],
      set: { enabled, planKey, activatedAt: enabled ? now : null, deactivatedAt: enabled ? null : now, suspendedAt: null, updatedAt: now },
    });
  }

  // An explicit admin plan change ends the one-time legacy feature exemptions.
  await tx.execute(sql`delete from organization_feature_grants where organization_id=${organizationId}::uuid and source='grandfathered'`);
  await tx.execute(sql`delete from organization_plan_legacy_access where organization_id=${organizationId}::uuid`);
  await tx.insert(platformAuditLogsTable).values({
    actorUserId: user.id, actorEmail: user.email, ...requestMeta(req),
    organizationId,
    action: "platform.plan.changed",
    entityType: "organization_subscription",
    entityId: organizationId,
    previousValues: previousSubscription,
    newValues: { planKey, billingStatus, enabledModules: Array.from(enabledKeys) },
  });
  });

  res.json({ planKey, billingStatus, subscription: await subscriptionForOrganization(organizationId), modules: await moduleRowsForOrganization(organizationId) });
});

export default router;
