import { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/service";
import type { BackupJobDeps } from "./backupJob";
import { readShippedMigrations } from "./healthChecks";
import type { Mailer } from "./notifications";
import { resolveBackupRoot } from "./paths";
import type { RestoreFlowDeps } from "./restoreFlow";
import { databaseHostOf, resolveBackupDatabaseUrl, resolveRestoreDatabaseUrl } from "./sqlClient";

/**
 * Production wiring for the backup engine (Next.js server + CLI scripts).
 * Connection URLs are read from the environment at call time and are never
 * returned, logged or stored — only the host name is persisted.
 */

const productionMailer: Mailer = (message) =>
  sendEmail({
    to: message.to,
    sender: "system",
    template: message.template,
    subject: message.subject,
    html: message.html,
    text: message.text,
    relatedType: message.relatedType,
    relatedId: message.relatedId,
    allowTemplateOverride: false,
  });

let overrides: Partial<BackupJobDeps & RestoreFlowDeps> | null = null;

/** Test-only: replace parts of the production wiring (e.g. a temp backup root or a fake mailer). */
export function __setBackupDepsOverridesForTests(value: Partial<BackupJobDeps & RestoreFlowDeps> | null): void {
  if (process.env.BITORON_BACKUP_TEST_MODE !== "1" || process.env.NODE_ENV === "production") {
    throw new Error("Backup dependency overrides are only available in backup test mode.");
  }
  overrides = value;
}

function openClient(url: string): { client: PrismaClient; dispose: () => Promise<void> } {
  const client = new PrismaClient({ datasources: { db: { url } } });
  return { client, dispose: () => client.$disconnect() };
}

export function buildBackupJobDeps(): BackupJobDeps {
  const env = process.env;
  const base: BackupJobDeps = {
    prisma: prisma as unknown as PrismaClient,
    openDumpClient: () => openClient(resolveBackupDatabaseUrl(env)),
    root: resolveBackupRoot(),
    env,
    now: () => new Date(),
    models: Object.values(Prisma.ModelName),
    gitCommit: env.BITORON_BUILD_COMMIT ?? "unknown",
    appVersion: env.BITORON_APP_VERSION ?? "unknown",
    databaseHost: (() => {
      try {
        return databaseHostOf(resolveBackupDatabaseUrl(env));
      } catch {
        return "unknown";
      }
    })(),
    mailer: productionMailer,
  };
  return { ...base, ...(overrides ?? {}) } as BackupJobDeps;
}

export function buildRestoreFlowDeps(): RestoreFlowDeps {
  const backupDeps = buildBackupJobDeps();
  const base: RestoreFlowDeps = {
    prisma: backupDeps.prisma,
    env: backupDeps.env,
    now: backupDeps.now,
    root: backupDeps.root,
    mailer: backupDeps.mailer ?? null,
    backupDeps,
    openRestoreClient: () => {
      const url = resolveRestoreDatabaseUrl(backupDeps.env);
      if (!url) throw new Error("DIRECT_URL is not configured; restores never use the transaction pooler.");
      return openClient(url);
    },
    shippedMigrations: readShippedMigrations(),
  };
  return { ...base, ...(overrides ?? {}), backupDeps } as RestoreFlowDeps;
}
