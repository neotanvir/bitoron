import type { PrismaClient } from "@prisma/client";

/**
 * Server-side SUPER_ADMIN gate for every Backup & Recovery action.
 *
 * Identity (user id, email, session id) comes from the verified Better Auth
 * session; the role decision is ALWAYS made here from the database
 * (UserRole → Role.name = SUPER_ADMIN), never from anything the client sends.
 *
 * Tests can replace only the IDENTITY source (not the role check) via
 * __setBackupIdentityResolverForTests, which refuses to work unless
 * BITORON_BACKUP_TEST_MODE=1 and NODE_ENV is not "production".
 */

export class BackupAuthorizationError extends Error {
  constructor(message = "FORBIDDEN: SUPER_ADMIN role required.") {
    super(message);
    this.name = "BackupAuthorizationError";
  }
}

export interface BackupIdentity {
  id: string;
  email: string | null;
  sessionId: string;
}

type IdentityResolver = () => Promise<BackupIdentity | null>;

let identityOverride: IdentityResolver | null = null;
let prismaOverride: PrismaClient | null = null;

export function __setBackupIdentityResolverForTests(resolver: IdentityResolver | null, prisma?: PrismaClient | null): void {
  if (process.env.BITORON_BACKUP_TEST_MODE !== "1" || process.env.NODE_ENV === "production") {
    throw new Error("Backup identity override is only available in backup test mode.");
  }
  identityOverride = resolver;
  prismaOverride = prisma ?? null;
}

async function resolveIdentity(): Promise<BackupIdentity | null> {
  if (identityOverride) return identityOverride();
  const { requireAuth, getCurrentSessionId } = await import("@/lib/auth/serverAuth");
  const identity = await requireAuth();
  const sessionId = await getCurrentSessionId();
  if (!sessionId) return null;
  return { id: identity.id, email: identity.email, sessionId };
}

async function resolvePrisma(): Promise<PrismaClient> {
  if (prismaOverride) return prismaOverride;
  const { prisma } = await import("@/lib/prisma");
  return prisma;
}

export async function isSuperAdmin(prisma: PrismaClient, userId: string): Promise<boolean> {
  const count = await prisma.userRole.count({ where: { userId, role: { name: "SUPER_ADMIN" } } });
  return count > 0;
}

/** Throws BackupAuthorizationError unless the caller is an authenticated SUPER_ADMIN with a live session. */
export async function requireSuperAdmin(): Promise<BackupIdentity> {
  let identity: BackupIdentity | null;
  try {
    identity = await resolveIdentity();
  } catch {
    throw new BackupAuthorizationError("AUTHENTICATION_REQUIRED");
  }
  if (!identity?.id || !identity.sessionId) throw new BackupAuthorizationError("AUTHENTICATION_REQUIRED");
  const prisma = await resolvePrisma();
  if (!(await isSuperAdmin(prisma, identity.id))) throw new BackupAuthorizationError();
  return identity;
}
