import type { RequestHandler } from "express";
import type { ModuleKey } from "@workspace/platform-core";
import { getMembership, getOrCreateLocalUser } from "./auth";
import { hasModuleEntitlement } from "../lib/moduleEntitlements";

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export function requireModule(moduleKey: ModuleKey, paths?: readonly string[]): RequestHandler {
  return async (req, res, next) => {
    const scopedPath = req.path.toLowerCase().replace(/\/+$/, '');
    if (paths && !paths.some(path => scopedPath === path || scopedPath.startsWith(path + '/'))) return next();
    try {
      const rawOrganizationId = req.params["organizationId"];
      const organizationId = Array.isArray(rawOrganizationId)
        ? rawOrganizationId[0]
        : rawOrganizationId;
      if (!organizationId) {
        res.status(400).json({ error: "Organization id is required" });
        return;
      }
      const user = res.locals.planOrganizationId === organizationId ? res.locals.partyUser : await getOrCreateLocalUser(req);
      if (!user) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const membership = res.locals.planOrganizationId === organizationId ? res.locals.partyMembership : await getMembership(user.id, organizationId);
      if (!membership || membership.status !== 'ACTIVE') {
        res.status(403).json({ error: "Organization access denied" });
        return;
      }
      const allowed = res.locals.planAccess ? res.locals.planAccess.modules.includes(moduleKey) : await hasModuleEntitlement(organizationId, moduleKey);
      if (!allowed) {
        res.status(403).json({
          error: "Module is locked",
          moduleKey,
          upgradeRequired: true,
        });
        return;
      }
      if (!readMethods.has(req.method) && membership.role === "viewer") {
        res.status(403).json({ error: "Permission denied" });
        return;
      }
      res.locals.partyUser = user;
      res.locals.partyMembership = membership;
      res.locals.organizationRole = membership.role;
      next();
    } catch (error) {
      next(error);
    }
  };
}
