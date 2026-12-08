import { clerkClient, getAuth } from "@clerk/express";
import type { Request, RequestHandler } from "express";
import { and, eq } from "drizzle-orm";
import {
  db,
  organizationMembershipsTable,
  usersTable,
  type User,
} from "@workspace/db";

export function getAuthenticatedClerkUserId(req: Request): string | null {
  const localId = (req as Request & { localAuthUserId?: string }).localAuthUserId;
  if (localId) return localId;
  try {
    return getAuth(req).userId ?? null;
  } catch {
    return null;
  }
}

export const requireAuthentication: RequestHandler = (req, res, next) => {
  if (!getAuthenticatedClerkUserId(req)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
};

export async function getOrCreateLocalUser(
  req: Request,
): Promise<User | null> {
  const clerkUserId = getAuthenticatedClerkUserId(req);
  if (!clerkUserId) return null;

  const [existing] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.clerkUserId, clerkUserId))
    .limit(1);
  if (existing) return existing;

  const auth = getAuth(req);
  const claims = (auth.sessionClaims ?? {}) as Record<string, unknown>;
  let email: string | undefined;
  let displayName: string | undefined;

  try {
    const clerkUser = await clerkClient.users.getUser(clerkUserId);
    email =
      clerkUser.primaryEmailAddress?.emailAddress ??
      clerkUser.emailAddresses[0]?.emailAddress;
    displayName = clerkUser.fullName ?? clerkUser.username ?? undefined;
  } catch (error) {
    console.warn("Unable to fetch Clerk user profile; using verified session claims", {
      clerkUserId,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  email ??=
    typeof claims.email === "string"
      ? claims.email
      : typeof claims.email_address === "string"
        ? claims.email_address
        : undefined;
  email ??= `${clerkUserId}@clerk.local`;

  displayName ??=
    typeof claims.name === "string"
      ? claims.name
      : typeof claims.full_name === "string"
        ? claims.full_name
        : undefined;
  displayName ??= email.includes("@") ? email.split("@")[0] : "Workspace user";
  const [created] = await db
    .insert(usersTable)
    .values({ clerkUserId, email, displayName })
    .onConflictDoUpdate({
      target: usersTable.clerkUserId,
      set: { email, displayName },
    })
    .returning();
  return created ?? null;
}

export async function getMembership(
  userId: string,
  organizationId: string,
) {
  const [membership] = await db
    .select()
    .from(organizationMembershipsTable)
    .where(
      and(
        eq(organizationMembershipsTable.userId, userId),
        eq(organizationMembershipsTable.organizationId, organizationId),
      ),
    )
    .limit(1);
  return membership;
}