import {
  db,
  modulesTable,
  organizationModulesTable,
  organizationsTable,
} from "@workspace/db";
import {
  MODULE_REGISTRY,
  type ModuleKey,
  PLAN_MODULES, normalizePlan,
} from "@workspace/platform-core";
import { loadPlanAccess } from './planAccess';

export const STARTER_MODULES: ModuleKey[] = [...PLAN_MODULES.starter];
export const PROFESSIONAL_MODULES: ModuleKey[] = [...PLAN_MODULES.plus];
export const ENTERPRISE_MODULES: ModuleKey[] = [...PLAN_MODULES.enterprise];

export function modulesForPlan(planKey = "starter"): ModuleKey[] {
  const plan = normalizePlan(planKey);
  return plan ? [...PLAN_MODULES[plan]] : [];
}

export async function synchronizeModuleRegistry() {
  for (const module of MODULE_REGISTRY) {
    await db
      .insert(modulesTable)
      .values({
        key: module.key,
        name: module.name,
        nameAr: module.nameAr,
        description: module.description,
        descriptionAr: module.descriptionAr,
        category: module.category,
        icon: module.icon,
        route: module.route,
        status: module.status,
        sortOrder: module.sortOrder,
        dependencies: [...module.dependencies],
        availableForActivation: module.availableForActivation,
      })
      .onConflictDoUpdate({
        target: modulesTable.key,
        set: {
          name: module.name,
          nameAr: module.nameAr,
          description: module.description,
          descriptionAr: module.descriptionAr,
          category: module.category,
          icon: module.icon,
          route: module.route,
          status: module.status,
          sortOrder: module.sortOrder,
          dependencies: [...module.dependencies],
          availableForActivation: module.availableForActivation,
          updatedAt: new Date(),
        },
      });
  }

  const organizations = await db
    .select({ id: organizationsTable.id })
    .from(organizationsTable);
  if (organizations.length) {
    const values = organizations.flatMap((organization) =>
      modulesForPlan("starter").map((moduleKey) => ({
        organizationId: organization.id,
        moduleKey,
        enabled: true,
        planKey: "starter",
        activatedAt: new Date(),
      })),
    );
    if (values.length) {
      await db.insert(organizationModulesTable).values(values).onConflictDoNothing();
    }
  }
}

export async function enableFinanceForOrganization(organizationId: string, planKey = "starter") {
  await db
    .insert(organizationModulesTable)
    .values(
      modulesForPlan(planKey).map((moduleKey) => ({
        organizationId,
        moduleKey,
        enabled: true,
        planKey,
        activatedAt: new Date(),
      })),
    )
    .onConflictDoNothing();
}

export async function hasModuleEntitlement(
  organizationId: string,
  moduleKey: ModuleKey,
) {
  return (await loadPlanAccess(organizationId)).modules.includes(moduleKey);
}
