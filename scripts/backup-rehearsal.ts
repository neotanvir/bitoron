import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import { IntegrationDbSafetyError, installIntegrationTestDatabase } from "./integration-test-db";

/**
 * Backup & Recovery REHEARSAL — end-to-end drill against a LOCAL, disposable
 * copy of the application database and a RUNNING instance of the application
 * pointed at that same database.
 *
 *   REHEARSAL_DATABASE_URL=postgresql://…@127.0.0.1:5432/<disposable db>
 *   REHEARSAL_BASE_URL=http://localhost:3100        (app started against that db)
 *   npm run backup:rehearsal
 *
 * Refuses non-local databases (same fail-closed boundary as the integration
 * tests). It deliberately DAMAGES the rehearsal database and then restores it.
 *
 * Drill: baseline → scheduled backup → independent verification → trial
 * restore → corrupted-artifact refusal → emergency-backup failure →
 * mid-transaction failure → simulated disaster (truncate orders, corrupt
 * products, drop a table) → real restore with emergency backup and real HTTP
 * health checks → post-restore data, schema and application verification.
 */

type Step = { step: string; ok: boolean; details: string };

async function http(base: string, pathname: string): Promise<{ status: number; body: string }> {
  const res = await fetch(new URL(pathname, base), { cache: "no-store", signal: AbortSignal.timeout(30000) });
  return { status: res.status, body: await res.text() };
}

async function counts(prisma: PrismaClient): Promise<Record<string, number>> {
  const rows = await prisma.$queryRawUnsafe<Array<{ name: string; count: string }>>(
    `SELECT c.relname AS name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', c.relname), false, true, '')))[1]::text AS count
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1`,
  );
  return Object.fromEntries(rows.map((r) => [r.name, Number(r.count)]));
}

async function main() {
  const dbUrl = process.env.REHEARSAL_DATABASE_URL;
  const baseUrl = process.env.REHEARSAL_BASE_URL;
  if (!dbUrl || !baseUrl) {
    console.error("REHEARSAL_DATABASE_URL (local disposable database) and REHEARSAL_BASE_URL (app running against it) are required.");
    process.exit(2);
  }
  const base = new URL(baseUrl);
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(base.hostname)) {
    console.error("REHEARSAL_BASE_URL must be a local application instance.");
    process.exit(2);
  }

  process.env.TEST_DATABASE_URL = dbUrl;
  let prisma: PrismaClient;
  try {
    ({ prisma } = await installIntegrationTestDatabase());
  } catch (err) {
    if (err instanceof IntegrationDbSafetyError) {
      console.error(`SAFETY FAILURE: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bitoron-rehearsal-"));
  const secret = "rehearsal-session-secret-0123456789abcdef";
  const env: Record<string, string | undefined> = {
    ...process.env,
    DATABASE_URL: dbUrl,
    DIRECT_URL: dbUrl,
    BACKUP_STORAGE_DIR: root,
    BACKUP_RESTORE_ENABLED: "true",
    BACKUP_RESTORE_TRIAL_ENABLED: "true",
    RESTORE_HEALTH_CHECK_BASE_URL: base.origin,
    BETTER_AUTH_SECRET: secret,
    BACKUP_RESTORE_REQUESTS_PER_HOUR: "50",
    BACKUP_ALERT_EMAILS: "rehearsal@test.bitoron.bd",
  };
  Object.assign(process.env, env);

  const { runBackupJob, runRestoreTrialJob, verifyBackupRecordJob } = await import("../src/lib/backup/backupJob");
  const { verifyBackup } = await import("../src/lib/backup/verify");
  const { readShippedMigrations } = await import("../src/lib/backup/healthChecks");
  const flowModule = await import("../src/lib/backup/restoreFlow");
  const { artifactFileName, backupFilePath, MANIFEST_FILENAME } = await import("../src/lib/backup/paths");

  const mails: Array<{ relatedId?: string; text: string; template: string }> = [];
  const backupDeps = {
    prisma,
    openDumpClient: () => {
      const client = new PrismaClient({ datasources: { db: { url: dbUrl } } });
      return { client, dispose: () => client.$disconnect() };
    },
    root,
    env,
    now: () => new Date(),
    models: Object.values(Prisma.ModelName),
    gitCommit: process.env.BITORON_BUILD_COMMIT ?? "rehearsal",
    appVersion: "rehearsal",
    databaseHost: "127.0.0.1",
    mailer: async (m: { relatedId?: string; text: string; template: string }) => {
      mails.push(m);
      return { success: true };
    },
  };
  const flow = {
    prisma,
    env,
    now: () => new Date(),
    root,
    mailer: backupDeps.mailer,
    backupDeps,
    openRestoreClient: () => {
      const client = new PrismaClient({ datasources: { db: { url: dbUrl } } });
      return { client, dispose: () => client.$disconnect() };
    },
    shippedMigrations: readShippedMigrations(),
    heartbeatIntervalMs: 2000,
  } as unknown as Parameters<typeof flowModule.executeRestoreRequest>[0];

  const steps: Step[] = [];
  const record = (step: string, ok: boolean, details: string) => {
    steps.push({ step, ok, details });
    console.log(`${ok ? "✅" : "❌"} ${step}: ${details}`);
    if (!ok) throw new Error(`Rehearsal step failed: ${step}`);
  };

  const superAdmin = await (async () => {
    const role = await prisma.role.upsert({ where: { name: "SUPER_ADMIN" }, create: { name: "SUPER_ADMIN" }, update: {} });
    const user = await prisma.user.upsert({
      where: { phone: "01700006001" },
      create: { name: "Rehearsal Super Admin", phone: "01700006001", email: "rehearsal.super@test.bitoron.bd", emailVerified: true, status: "ACTIVE" },
      update: { emailVerified: true },
    });
    await prisma.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: role.id } }, create: { userId: user.id, roleId: role.id }, update: {} });
    return user;
  })();
  const actor = { id: superAdmin.id, email: superAdmin.email, sessionId: "rehearsal-session", ipAddress: "127.0.0.1", userAgent: "backup-rehearsal" };
  // Restores require a fresh sign-in session; restores also clear Session data, so (re)create it before each request.
  const ensureFreshSession = async () => {
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await prisma.session.upsert({
      where: { id: actor.sessionId },
      create: { id: actor.sessionId, token: `rehearsal-${crypto.randomBytes(16).toString("hex")}`, userId: superAdmin.id, expiresAt },
      update: { createdAt: new Date(), expiresAt },
    });
  };
  const codeFor = (id: string) => {
    const m = [...mails].reverse().find((x) => x.relatedId === id && x.template === "restore-authorization-code");
    const match = m?.text.match(/\b(\d{8})\b/);
    assert.ok(match, "authorization code email captured");
    return match[1];
  };
  const authorizeAndClaim = async (backupRecordId: string) => {
    await ensureFreshSession();
    const created = await flowModule.createRestoreRequest(flow, actor, backupRecordId);
    if (!created.ok) throw new Error(`request refused: ${created.message}`);
    const id = created.request.id;
    const sent = await flowModule.sendRestoreCode(flow, actor, id);
    if (!sent.ok) throw new Error(sent.message);
    const verified = await flowModule.verifyRestoreCodeForRequest(flow, actor, id, codeFor(id));
    if (!verified.ok) throw new Error(verified.message);
    const claimed = await flowModule.claimRestoreExecution(flow, actor, id);
    if (!claimed.ok) throw new Error(claimed.message);
    return id;
  };

  try {
    // 0. Baseline application access
    await prisma.restoreRequest.deleteMany({});
    await prisma.backupJobLock.deleteMany({});
    const product = await prisma.product.findFirst({ where: { status: "ACTIVE", deletedAt: null, isAvailableForCustomers: true }, orderBy: { createdAt: "asc" } });
    assert.ok(product, "rehearsal database has an active product");
    const baselineVersion = await http(base.origin, "/api/version");
    const baselineProduct = await http(base.origin, `/products/${product.slug}`);
    record("baseline application access", baselineVersion.status === 200 && baselineProduct.status === 200 && !baselineProduct.body.includes("CORRUPTED "), `/api/version ${baselineVersion.status}, /products/${product.slug} ${baselineProduct.status}`);
    const baseline = await counts(prisma);

    // 1. Scheduled backup
    const backup = await runBackupJob(backupDeps as never, { type: "SCHEDULED", createdBy: "system:rehearsal", runRetention: true });
    record("create scheduled backup", backup.ok && backup.status === "RECOVERABLE", `${backup.backupId} ${backup.status}`);
    const manifest = JSON.parse(fs.readFileSync(backupFilePath(root, backup.backupId!, MANIFEST_FILENAME), "utf8"));

    // 2. Independent verification of exactly this backup
    const independent = await verifyBackup({ root, backupId: backup.backupId! });
    record("independent verification", independent.recoverable, `${independent.checks.length} checks, ${independent.stats?.statements} statements, ${independent.stats?.dataRows} rows`);

    // 3. Trial restore (rolled back)
    const trial = await runRestoreTrialJob(backupDeps as never, backup.recordId!);
    record("trial restore (rolled back)", trial.ok && JSON.stringify(await counts(prisma)) === JSON.stringify({ ...baseline, BackupRecord: baseline.BackupRecord + 1 }), `${trial.report?.tables} tables, ${trial.report?.dataRows} rows, ${trial.report?.durationMs} ms`);

    // 4. Failure: corrupted artifact is refused, then accepted again once intact
    const artifact = backupFilePath(root, backup.backupId!, artifactFileName(backup.backupId!));
    const original = fs.readFileSync(artifact);
    const tampered = Buffer.from(original);
    tampered[Math.floor(tampered.length / 2)] ^= 0xff;
    fs.writeFileSync(artifact, tampered);
    const corrupt = await verifyBackupRecordJob(backupDeps as never, backup.recordId!);
    const refused = await flowModule.createRestoreRequest(flow, actor, backup.recordId!);
    fs.writeFileSync(artifact, original);
    const reverified = await verifyBackupRecordJob(backupDeps as never, backup.recordId!);
    record("corrupted artifact is refused", !corrupt.ok && !refused.ok && reverified.ok, `verify on tampered artifact: ${corrupt.status}; restore request: ${refused.ok ? "ACCEPTED (bad)" : refused.reason}; after repair: ${reverified.status}`);
    await prisma.backupRecord.update({ where: { id: backup.recordId! }, data: { status: "RESTORE_TESTED" } });

    // 5. Failure: emergency backup failure blocks restore, data unchanged
    const emergencyFailId = await authorizeAndClaim(backup.recordId!);
    const before5 = await counts(prisma);
    const r5 = await flowModule.executeRestoreRequest(
      { ...flow, emergencyBackupImpl: async () => ({ ok: false, busy: false, backupId: null, recordId: null, status: "FAILED", recoverable: false, snapshotConsistent: false, offsiteStatus: null, failureStage: "DUMP", error: "simulated emergency backup failure" }) } as never,
      emergencyFailId,
    );
    const after5 = await counts(prisma);
    const unchanged5 = Object.keys(before5).every((t) => ["BackupRecord", "RestoreRequest", "BackupJobLock"].includes(t) || before5[t] === after5[t]);
    record("emergency backup failure blocks restore", r5?.status === "FAILED" && r5.failureStage === "EMERGENCY_BACKUP" && unchanged5, `${r5?.status} at ${r5?.failureStage}; application data unchanged: ${unchanged5}`);

    // 6. Simulated disaster
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE "Order" CASCADE`);
    await prisma.$executeRawUnsafe(`UPDATE "Product" SET "name" = 'CORRUPTED ' || "name"`);
    await prisma.$executeRawUnsafe(`DROP TABLE "Wishlist"`);
    const damaged = await counts(prisma);
    record("simulated disaster applied", damaged.Order === 0 && !("Wishlist" in damaged), `orders ${baseline.Order}→${damaged.Order}, products renamed, Wishlist table dropped`);
    // Proves the running application really reads the rehearsal database.
    const damagedPage = await http(base.origin, `/products/${product.slug}`);
    record("application serves the damaged rehearsal data", damagedPage.status === 200 && damagedPage.body.includes("CORRUPTED "), `/products/${product.slug} ${damagedPage.status} shows corrupted name`);

    // 7. Failure: mid-transaction failure rolls back the damaged state exactly
    const midId = await authorizeAndClaim(backup.recordId!);
    const r7 = await flowModule.executeRestoreRequest(
      { ...flow, restoreHooks: { onStage: (s: string) => { if (s === "moved") throw new Error("simulated failure after swap, before commit"); } } } as never,
      midId,
    );
    const after7 = await counts(prisma);
    const stillDamaged = after7.Order === 0 && !("Wishlist" in after7);
    record("failure inside restore transaction rolls back", r7?.status === "FAILED" && r7.failureStage === "RESTORE" && stillDamaged, `${r7?.status} at ${r7?.failureStage}; state unchanged (still damaged): ${stillDamaged}`);

    // 8. Real restore with real emergency backup and real HTTP health checks
    const restoreId = await authorizeAndClaim(backup.recordId!);
    const r8 = await flowModule.executeRestoreRequest(flow, restoreId);
    const healthChecks = (r8?.healthChecks as Array<{ check: string; status: string; details: string }> | null) ?? [];
    record("restore completed with health checks", r8?.status === "COMPLETED", `${r8?.status}; ${healthChecks.filter((c) => c.status === "PASS").length}/${healthChecks.length} health checks passed${r8?.failureReason ? `; ${r8.failureReason}` : ""}`);
    for (const c of healthChecks) console.log(`     ${c.status} ${c.check} — ${c.details}`);

    // 9. Post-restore verification: data, schema, application
    const restored = await counts(prisma);
    // Ephemeral auth tables are written by the live application itself (sessions / rate limits from the
    // health-check and verification requests), so they are excluded from the exact comparison.
    const mismatches = manifest.tables
      .filter((t: { name: string }) => !["BackupRecord", "RestoreRequest", "BackupJobLock", "Session", "RateLimit", "Verification", "VerificationToken"].includes(t.name))
      .filter((t: { name: string; dataRows: number }) => restored[t.name] !== (t.name === "AuditLog" ? t.dataRows + 1 : t.dataRows))
      .map((t: { name: string }) => t.name);
    record("restored data matches backup", mismatches.length === 0, mismatches.length ? `mismatch: ${mismatches.join(", ")}` : `${manifest.tables.length} tables exact (orders ${restored.Order}, products ${restored.Product}, Wishlist restored)`);
    const corrupted = await prisma.product.count({ where: { name: { startsWith: "CORRUPTED " } } });
    record("representative data restored", corrupted === 0 && restored.Order === baseline.Order, `corrupted product names remaining: ${corrupted}; orders ${restored.Order}/${baseline.Order}`);
    const migrations = await flowModule.readLiveMigrations(prisma);
    record("schema version preserved", JSON.stringify(migrations) === JSON.stringify([...manifest.migrations.names].sort()), `${migrations.length} migrations, head ${migrations.at(-1)}`);
    const emergency = r8?.emergencyBackupId ? await prisma.backupRecord.findUnique({ where: { id: r8.emergencyBackupId } }) : null;
    // The emergency backup captured the DAMAGED database (Wishlist dropped), so it must be a verified,
    // structurally consistent snapshot whose only failed check is application completeness (Wishlist).
    const emergencyVerification = emergency ? await verifyBackup({ root, backupId: emergency.timestampId, expected: { sha256: emergency.sha256, artifactSizeBytes: emergency.artifactSizeBytes } }) : null;
    const emergencyFailures = emergencyVerification?.checks.filter((c) => c.status === "FAIL") ?? [];
    record(
      "emergency backup is a verified faithful snapshot of the damaged database",
      !!emergencyVerification && emergencyVerification.integrityVerified && emergencyVerification.snapshotConsistent && emergencyFailures.length === 1 && /Wishlist/.test(emergencyFailures[0].details),
      `${emergency?.timestampId} ${emergency?.status}; integrity ${emergencyVerification?.integrityVerified}; consistent ${emergencyVerification?.snapshotConsistent}; only missing: ${emergencyFailures.map((c) => c.details).join("; ")}`,
    );
    const appVersion = await http(base.origin, "/api/version");
    const appProduct = await http(base.origin, `/products/${product.slug}`);
    const appHome = await http(base.origin, "/");
    record(
      "application access after restore",
      appVersion.status === 200 && appProduct.status === 200 && appHome.status === 200 && !appProduct.body.includes("CORRUPTED "),
      `/api/version ${appVersion.status}, / ${appHome.status}, /products/${product.slug} ${appProduct.status} (restored name rendered)`,
    );
    const logEvents = fs.readFileSync(path.join(root, "restore_log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((e) => e.requestId === restoreId).map((e) => e.event);
    record("external restore log complete", ["RESTORE_STARTED", "RESTORE_COMMITTED", "HEALTH_CHECK_RESULT", "RESTORE_COMPLETED"].every((e) => logEvents.includes(e)), logEvents.join(" → "));

    console.log(`\nREHEARSAL PASSED — ${steps.length} steps`);
  } catch (err) {
    console.error(`\nREHEARSAL FAILED: ${err instanceof Error ? err.message : err}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Rehearsal crashed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
