import "server-only";
import { prisma } from "@/lib/prisma";
import { highestRoleOf, ROLE_LABELS, type Role } from "@/lib/admin/rbac";

export interface ResolvedActor {
  name: string;
  role: Role | null;
}

/**
 * Batch-resolves a list of loose `createdBy`/`actorId` User-id strings (as
 * stored, with no FK, on `OrderTimeline.createdBy`, `OrderNote.createdBy`,
 * and `AuditLog.userId`) to a display name and the user's current highest
 * role. Deliberately a plain id lookup, not a schema-level join or a
 * denormalized name column — see the Phase 3A audit's "no unnecessary
 * schema changes" constraint.
 */
export async function resolveActors(ids: Array<string | null | undefined>): Promise<Map<string, ResolvedActor>> {
  const distinctIds = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (distinctIds.length === 0) return new Map();

  const users = await prisma.user.findMany({
    where: { id: { in: distinctIds } },
    select: { id: true, name: true, roles: { select: { role: { select: { name: true } } } } },
  });

  const map = new Map<string, ResolvedActor>();
  for (const user of users) {
    map.set(user.id, {
      name: user.name,
      role: highestRoleOf(user.roles.map((r) => r.role.name)),
    });
  }
  return map;
}

/** "Rahim (Admin)" / "Rahim" (no resolvable role) / "System" (no actor id). */
export function actorLabel(actor: ResolvedActor | undefined): string {
  if (!actor) return "System";
  return actor.role ? `${actor.name} (${ROLE_LABELS[actor.role]})` : actor.name;
}
