import type { PrismaClient } from "@prisma/client";

/**
 * Lease-based mutual exclusion backed by the BackupJobLock table.
 *
 * Acquire is ONE atomic statement: insert the lock row, or take over an
 * existing row only if its lease has expired. Two concurrent callers can
 * never both receive `acquired: true` for the same key. This works across
 * processes/instances and through PgBouncer transaction pooling (session
 * advisory locks do not). A holder that dies simply stops heartbeating and
 * the lease lapses.
 */

export const LOCK_KEYS = {
  backup: "backup",
  restore: "restore",
} as const;

export type LockKey = (typeof LOCK_KEYS)[keyof typeof LOCK_KEYS];

export async function acquireJobLock(
  prisma: PrismaClient,
  key: LockKey,
  holder: string,
  leaseSeconds: number,
): Promise<boolean> {
  const seconds = Math.max(5, Math.trunc(leaseSeconds));
  const rows = await prisma.$queryRawUnsafe<Array<{ holder: string }>>(
    `INSERT INTO "BackupJobLock" ("key", "holder", "acquiredAt", "expiresAt", "heartbeatAt")
     VALUES ($1, $2, now(), now() + make_interval(secs => ${seconds}), now())
     ON CONFLICT ("key") DO UPDATE
        SET "holder" = EXCLUDED."holder",
            "acquiredAt" = now(),
            "expiresAt" = EXCLUDED."expiresAt",
            "heartbeatAt" = now()
      WHERE "BackupJobLock"."expiresAt" < now()
     RETURNING "holder"`,
    key,
    holder,
  );
  return rows.length === 1 && rows[0].holder === holder;
}

/** Extends the lease only if `holder` still owns it. Returns false if the lock was lost. */
export async function heartbeatJobLock(prisma: PrismaClient, key: LockKey, holder: string, leaseSeconds: number): Promise<boolean> {
  const seconds = Math.max(5, Math.trunc(leaseSeconds));
  const count = await prisma.$executeRawUnsafe(
    `UPDATE "BackupJobLock"
        SET "expiresAt" = now() + make_interval(secs => ${seconds}), "heartbeatAt" = now()
      WHERE "key" = $1 AND "holder" = $2 AND "expiresAt" >= now()`,
    key,
    holder,
  );
  return count === 1;
}

export async function releaseJobLock(prisma: PrismaClient, key: LockKey, holder: string): Promise<void> {
  await prisma.$executeRawUnsafe(`DELETE FROM "BackupJobLock" WHERE "key" = $1 AND "holder" = $2`, key, holder);
}

export async function readJobLock(
  prisma: PrismaClient,
  key: LockKey,
): Promise<{ holder: string; expiresAt: Date; active: boolean } | null> {
  const row = await prisma.backupJobLock.findUnique({ where: { key } });
  if (!row) return null;
  return { holder: row.holder, expiresAt: row.expiresAt, active: row.expiresAt.getTime() > Date.now() };
}

/** Runs a heartbeat on an interval; the returned stop() must be called in a finally block. */
export function startLockHeartbeat(
  prisma: PrismaClient,
  key: LockKey,
  holder: string,
  leaseSeconds: number,
  onLost: () => void,
): () => void {
  const intervalMs = Math.max(2000, Math.floor((leaseSeconds * 1000) / 3));
  const timer = setInterval(() => {
    heartbeatJobLock(prisma, key, holder, leaseSeconds)
      .then((ok) => {
        if (!ok) onLost();
      })
      .catch(() => onLost());
  }, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
