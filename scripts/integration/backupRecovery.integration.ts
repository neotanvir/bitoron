import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import { runBackupJob, runRestoreTrialJob, verifyBackupRecordJob, type BackupJobDeps } from "../../src/lib/backup/backupJob";
import { toBackupRecordDTO } from "../../src/lib/backup/restoreDto";
import { __setBackupIdentityResolverForTests } from "../../src/lib/backup/authz";
import { readShippedMigrations } from "../../src/lib/backup/healthChecks";
import { getBackupCenterState } from "../../src/lib/backup/monitoring";
import type { MailMessage } from "../../src/lib/backup/notifications";
import type { RemoteFs } from "../../src/lib/backup/offsite";
import { backupFilePath, MANIFEST_FILENAME } from "../../src/lib/backup/paths";
import {
  abortRestoreRequest,
  claimRestoreExecution,
  createRestoreRequest,
  executeRestoreRequest,
  expireStaleRestoreRequests,
  sendRestoreCode,
  verifyRestoreCodeForRequest,
  type RestoreActor,
  type RestoreFlowDeps,
} from "../../src/lib/backup/restoreFlow";
import { __setBackupDepsOverridesForTests } from "../../src/lib/backup/serverDeps";
import { applyAdminUserProfileUpdate } from "../../src/lib/admin/userProfileUpdate";
import * as actions from "../../src/app/actions/admin/backupActions";

/**
 * Backup & Recovery behavioural integration tests — LOCAL disposable
 * database only (installed by scripts/integration-test-db.ts; the runner
 * refuses anything but a local TEST_DATABASE_URL).
 *
 * WARNING: this suite performs REAL restores (drop + recreate of every
 * application table) against the test database. Never point it at a
 * database you want to keep.
 */

const TEST_SECRET = "integration-test-session-secret-0123456789";

interface Ctx {
  prisma: PrismaClient;
  url: string;
  root: string;
  mails: MailMessage[];
  mailFail: { value: boolean };
  httpStatus: { value: number };
  env: Record<string, string | undefined>;
}

function codeFromMail(ctx: Ctx, requestId: string): string {
  const mail = [...ctx.mails].reverse().find((m) => m.relatedId === requestId && m.template === "restore-authorization-code");
  assert.ok(mail, "authorization email captured");
  const match = mail.text.match(/\b(\d{8})\b/);
  assert.ok(match, "code present in email");
  return match[1];
}

function makeBackupDeps(ctx: Ctx, overrides: Partial<BackupJobDeps> = {}): BackupJobDeps {
  return {
    prisma: ctx.prisma,
    openDumpClient: () => {
      const client = new PrismaClient({ datasources: { db: { url: ctx.url } } });
      return { client, dispose: () => client.$disconnect() };
    },
    root: ctx.root,
    env: ctx.env,
    now: () => new Date(),
    models: Object.values(Prisma.ModelName),
    gitCommit: "itest",
    appVersion: "0.0.0-itest",
    databaseHost: "127.0.0.1",
    mailer: async (m) => {
      ctx.mails.push(m);
      return ctx.mailFail.value ? { success: false, error: "smtp down" } : { success: true };
    },
    ...overrides,
  };
}

function makeFlowDeps(ctx: Ctx, overrides: Partial<RestoreFlowDeps> = {}): RestoreFlowDeps {
  const backupDeps = makeBackupDeps(ctx);
  return {
    prisma: ctx.prisma,
    env: ctx.env,
    now: () => new Date(),
    root: ctx.root,
    mailer: backupDeps.mailer ?? null,
    backupDeps,
    openRestoreClient: () => {
      const client = new PrismaClient({ datasources: { db: { url: ctx.url } } });
      return { client, dispose: () => client.$disconnect() };
    },
    healthFetch: async () => ({ status: ctx.httpStatus.value, json: async () => ({ status: ctx.httpStatus.value === 200 ? "online" : "down" }) }),
    shippedMigrations: readShippedMigrations(),
    heartbeatIntervalMs: 1000,
    ...overrides,
  };
}

async function tableCounts(prisma: PrismaClient): Promise<Record<string, number>> {
  const rows = await prisma.$queryRawUnsafe<Array<{ name: string; count: string }>>(
    `SELECT c.relname AS name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', c.relname), false, true, '')))[1]::text AS count
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1`,
  );
  return Object.fromEntries(rows.map((r) => [r.name, Number(r.count)]));
}

async function waitForTerminal(prisma: PrismaClient, requestId: string, timeoutMs = 180000): Promise<string> {
  const started = Date.now();
  for (;;) {
    const r = await prisma.restoreRequest.findUnique({ where: { id: requestId } });
    if (r && ["COMPLETED", "FAILED", "RESTORED_HEALTH_CHECK_FAILED", "UNKNOWN_RECOVERY_REQUIRED", "ABORTED", "EXPIRED"].includes(r.status)) return r.status;
    if (Date.now() - started > timeoutMs) throw new Error(`restore ${requestId} did not finish (last status ${r?.status})`);
    await new Promise((res) => setTimeout(res, 500));
  }
}

async function ensureUser(prisma: PrismaClient, phone: string, email: string, role: string, emailVerified = true): Promise<string> {
  const roleRow = await prisma.role.upsert({ where: { name: role }, create: { name: role }, update: {} });
  const user = await prisma.user.upsert({
    where: { phone },
    create: { name: `itest ${role}`, phone, email, emailVerified, status: "ACTIVE" },
    update: { email, emailVerified },
  });
  await prisma.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: roleRow.id } }, create: { userId: user.id, roleId: roleRow.id }, update: {} });
  return user.id;
}

/** Upserts a real Better Auth Session row (restores require a fresh, unexpired session of the requester). */
async function ensureSession(prisma: PrismaClient, id: string, userId: string, opts: { createdAt?: Date; expiresAt?: Date } = {}): Promise<void> {
  const createdAt = opts.createdAt ?? new Date();
  const expiresAt = opts.expiresAt ?? new Date(Date.now() + 60 * 60 * 1000);
  await prisma.session.upsert({
    where: { id },
    create: { id, token: `itest-token-${id}-${Date.now()}`, userId, createdAt, expiresAt },
    update: { userId, createdAt, expiresAt },
  });
}

async function trailFor(prisma: PrismaClient, requestId: string): Promise<{ details: Record<string, unknown>; ipAddress: string | null } | null> {
  const row = await prisma.auditLog.findFirst({ where: { action: "RESTORE_AUTHORIZATION_TRAIL", entityType: "RestoreRequest", entityId: requestId } });
  return row ? { details: row.details as Record<string, unknown>, ipAddress: row.ipAddress } : null;
}

function sessionBindingSafe(serialized: string, secretValues: Array<string | null | undefined>): boolean {
  return secretValues.every((v) => !v || !serialized.includes(v));
}

export async function runBackupRecoveryIntegrationTests(prisma: PrismaClient, url: string): Promise<void> {
  console.log("--- TEST G: Backup & Recovery (real PostgreSQL, disposable) ---");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bitoron-backup-itest-"));
  const savedEnv = { ...process.env };
  const env: Record<string, string | undefined> = {
    ...process.env,
    DATABASE_URL: url,
    DIRECT_URL: url,
    BACKUP_STORAGE_DIR: root,
    BACKUP_RESTORE_ENABLED: "true",
    BACKUP_RESTORE_TRIAL_ENABLED: "true",
    RESTORE_HEALTH_CHECK_BASE_URL: "http://health.itest.local",
    BETTER_AUTH_SECRET: TEST_SECRET,
    BACKUP_ALERT_EMAILS: "alerts@test.bitoron.bd",
    BACKUP_RESTORE_REQUESTS_PER_HOUR: "100",
    HOSTINGER_SFTP_HOST: "",
    HOSTINGER_SFTP_USER: "",
  };
  Object.assign(process.env, env, { BITORON_BACKUP_TEST_MODE: "1" });
  const ctx: Ctx = { prisma, url, root, mails: [], mailFail: { value: false }, httpStatus: { value: 200 }, env };

  try {
    // Actors (created BEFORE the backups so a restore keeps them).
    const superA = await ensureUser(prisma, "01700007001", "super.a@test.bitoron.bd", "SUPER_ADMIN");
    const superB = await ensureUser(prisma, "01700007002", "super.b@test.bitoron.bd", "SUPER_ADMIN");
    const adminU = await ensureUser(prisma, "01700007003", "admin.u@test.bitoron.bd", "ADMIN");
    const resellerU = await ensureUser(prisma, "01700007004", "reseller.u@test.bitoron.bd", "RESELLER");
    const customerU = await ensureUser(prisma, "01700007005", "customer.u@test.bitoron.bd", "CUSTOMER");
    const superC = await ensureUser(prisma, "01700007006", "super.c.unverified@test.bitoron.bd", "SUPER_ADMIN", false);
    const A: RestoreActor = { id: superA, email: "super.a@test.bitoron.bd", sessionId: "session-A-1", ipAddress: "203.0.113.10", userAgent: "itest-browser/1.0" };
    const A2: RestoreActor = { ...A, sessionId: "session-A-2" };
    const B: RestoreActor = { id: superB, email: "super.b@test.bitoron.bd", sessionId: "session-B-1" };
    const C: RestoreActor = { id: superC, email: "super.c.unverified@test.bitoron.bd", sessionId: "session-C-1" };
    // Restores clear Session data (it is never backed up), so these are re-created after each committed restore.
    const ensureSessions = async () => {
      await ensureSession(prisma, A.sessionId, superA);
      await ensureSession(prisma, A2.sessionId, superA);
      await ensureSession(prisma, B.sessionId, superB);
      await ensureSession(prisma, C.sessionId, superC);
    };
    await ensureSessions();
    await prisma.restoreRequest.deleteMany({});
    await prisma.backupJobLock.deleteMany({});

    // G1. Real dump → RECOVERABLE; manifest carries no row data; trial restore rolls back cleanly.
    const before = await tableCounts(prisma);
    const first = await runBackupJob(makeBackupDeps(ctx), { type: "MANUAL", createdBy: superA });
    assert.strictEqual(first.ok, true, `backup failed: ${first.failureStage} ${first.error}`);
    assert.strictEqual(first.status, "RECOVERABLE");
    const manifestText = fs.readFileSync(backupFilePath(root, first.backupId!, MANIFEST_FILENAME), "utf8");
    const manifest = JSON.parse(manifestText);
    assert.strictEqual(manifest.tables.length, Object.keys(before).length, "every public table is in the dump");
    for (const t of ["Session", "Verification", "VerificationToken", "RateLimit", "RestoreRequest", "BackupJobLock"]) {
      assert.strictEqual(manifest.tables.find((x: { name: string }) => x.name === t)?.dataRows, 0, `${t} data excluded`);
    }
    assert.ok(!/password|scrypt|\$2[aby]\$|token/i.test(manifestText.replace(/"(VerificationToken|Session|Account)"/g, "")), "manifest has no credential material");
    const trial = await runRestoreTrialJob(makeBackupDeps(ctx), first.recordId!);
    assert.strictEqual(trial.ok, true, `trial failed: ${trial.error}`);
    const leftover = await prisma.$queryRawUnsafe<Array<{ n: number }>>(`SELECT count(*)::int AS n FROM pg_namespace WHERE nspname LIKE 'bitoron_restore_%'`);
    assert.strictEqual(leftover[0].n, 0, "trial schema rolled back");
    assert.deepStrictEqual(await tableCounts(prisma), { ...before, BackupRecord: before.BackupRecord + 1 }, "trial did not modify application data");
    assert.strictEqual((await prisma.backupRecord.findUnique({ where: { id: first.recordId! } }))?.status, "RESTORE_TESTED");
    console.log("  ✅ PASS: G1 real dump is RECOVERABLE; no row data in manifest; trial restore rolls back without side effects");

    // G1b. A failed trial restore demotes the backup to VERIFIED (never RECOVERABLE); re-verify keeps it there;
    // it cannot be selected for restore; a later successful trial re-promotes it.
    const failingTrial = await runRestoreTrialJob(
      makeBackupDeps(ctx, { trialImpl: async () => ({ ok: false, schema: "bitoron_restore_trial_itest", statements: 0, tables: 0, dataRows: 0, problems: ["simulated trial failure"], durationMs: 1 }) }),
      first.recordId!,
    );
    assert.strictEqual(failingTrial.ok, false);
    const demoted = await prisma.backupRecord.findUnique({ where: { id: first.recordId! } });
    assert.strictEqual(demoted?.status, "VERIFIED", "failed trial restore → VERIFIED, not RECOVERABLE");
    assert.strictEqual(demoted?.recoverableAt, null);
    assert.strictEqual(demoted?.failureStage, "TRIAL_RESTORE");
    const reverifiedAfterTrial = await verifyBackupRecordJob(makeBackupDeps(ctx), first.recordId!);
    assert.strictEqual(reverifiedAfterTrial.ok, false, "re-verify does not report a trial-failed backup as recoverable");
    assert.strictEqual((await prisma.backupRecord.findUnique({ where: { id: first.recordId! } }))?.status, "VERIFIED", "re-verify cannot re-promote it");
    const demotedDto = toBackupRecordDTO((await prisma.backupRecord.findUnique({ where: { id: first.recordId! } }))!);
    assert.strictEqual(demotedDto.recoverable, false);
    assert.strictEqual(demotedDto.trialFailed, true);
    const retried = await runRestoreTrialJob(makeBackupDeps(ctx), first.recordId!);
    assert.strictEqual(retried.ok, true, `retry trial failed: ${retried.error}`);
    const repromoted = await prisma.backupRecord.findUnique({ where: { id: first.recordId! } });
    assert.strictEqual(repromoted?.status, "RESTORE_TESTED", "a successful trial re-promotes it");
    assert.ok(repromoted?.recoverableAt, "recoverableAt restored");
    assert.strictEqual(repromoted?.failureStage, null);
    console.log("  ✅ PASS: G1b failed trial restore → VERIFIED (sticky across re-verify); successful retry → RESTORE_TESTED");

    // G2. Backup concurrency lock.
    const concurrent = await Promise.all([1, 2, 3].map(() => runBackupJob(makeBackupDeps(ctx), { type: "MANUAL", createdBy: superA })));
    assert.strictEqual(concurrent.filter((r) => r.ok).length, 1, "exactly one concurrent backup runs");
    assert.strictEqual(concurrent.filter((r) => r.busy).length, 2, "the others are rejected as busy");
    console.log("  ✅ PASS: G2 concurrent Backup Now → exactly one runs, others rejected by the lock");

    // G3. Failed backups are recorded and visible; SFTP failures are visible.
    const failedBackup = await runBackupJob(makeBackupDeps(ctx, { dumpImpl: async () => { throw new Error("disk full (ENOSPC) postgresql://u:secretpw@h/db"); } }), { type: "MANUAL", createdBy: superA });
    assert.strictEqual(failedBackup.ok, false);
    const failedRecord = await prisma.backupRecord.findUnique({ where: { id: failedBackup.recordId! } });
    assert.strictEqual(failedRecord?.status, "FAILED");
    assert.strictEqual(failedRecord?.failureStage, "DUMP");
    assert.ok(!failedRecord?.errorMessage?.includes("secretpw"), "persisted error is sanitized");
    const state = await getBackupCenterState({ prisma, env, now: () => new Date(), root, actorId: superA });
    assert.ok(state.history.some((h) => h.id === failedBackup.recordId && h.recoveryState === "FAILED"), "failed backup appears in history");
    assert.ok(state.summary.lastFailed, "last failed backup reported");

    const sftpEnv = { ...env, HOSTINGER_SFTP_HOST: "sftp.itest.local", HOSTINGER_SFTP_USER: "u", HOSTINGER_SFTP_PASSWORD: "pw-itest" };
    const brokenRemote: RemoteFs = {
      connect: async () => undefined, mkdirp: async () => undefined, exists: async () => false, put: async () => undefined,
      size: async () => 1, sha256: async () => "0".repeat(64), rename: async () => undefined, remove: async () => undefined, end: async () => undefined,
    };
    const offsiteFailed = await runBackupJob(makeBackupDeps(ctx, { env: sftpEnv, remoteFsFactory: () => brokenRemote }), { type: "MANUAL", createdBy: superA });
    const offsiteRecord = await prisma.backupRecord.findUnique({ where: { id: offsiteFailed.recordId! } });
    assert.strictEqual(offsiteRecord?.offsiteStatus, "FAILED", "offsite failure recorded");
    assert.ok(offsiteRecord?.offsiteError, "offsite error visible");
    assert.strictEqual(offsiteRecord?.sftpUploaded, false);
    assert.strictEqual(offsiteRecord?.status, "RECOVERABLE", "local backup stays RECOVERABLE with a visible offsite failure");
    assert.ok(ctx.mails.some((m) => m.template === "backup-alert-offsite_failed"), "offsite failure alerted");
    console.log("  ✅ PASS: G3 failed backups and offsite failures are recorded, visible and alerted (errors sanitized)");

    // G4. Non-SUPER_ADMIN users cannot call any backup action (real DB role lookup).
    __setBackupDepsOverridesForTests({ mailer: makeBackupDeps(ctx).mailer, healthFetch: makeFlowDeps(ctx).healthFetch, env: process.env });
    const actionCalls: Array<[string, () => Promise<{ success: boolean; error?: string }>]> = [
      ["getBackupCenterStateAction", () => actions.getBackupCenterStateAction()],
      ["getActiveRestoreAction", () => actions.getActiveRestoreAction()],
      ["getRestoreStatusAction", () => actions.getRestoreStatusAction("x")],
      ["createManualBackupAction", () => actions.createManualBackupAction()],
      ["verifyBackupAction", () => actions.verifyBackupAction(first.recordId!)],
      ["runRestoreTrialAction", () => actions.runRestoreTrialAction(first.recordId!)],
      ["requestRestoreAction", () => actions.requestRestoreAction(first.recordId!)],
      ["resendRestoreCodeAction", () => actions.resendRestoreCodeAction("x")],
      ["verifyRestoreCodeAction", () => actions.verifyRestoreCodeAction("x", "12345678")],
      ["abortRestoreAction", () => actions.abortRestoreAction("x")],
      ["beginRestoreAction", () => actions.beginRestoreAction("x")],
    ];
    const backupCountBeforeRbac = await prisma.backupRecord.count();
    for (const [label, userId] of [["ADMIN", adminU], ["RESELLER", resellerU], ["CUSTOMER", customerU]] as const) {
      __setBackupIdentityResolverForTests(async () => ({ id: userId, email: `${label.toLowerCase()}@test.bitoron.bd`, sessionId: `s-${label}` }), prisma);
      for (const [name, call] of actionCalls) {
        const r = await call();
        assert.strictEqual(r.success, false, `${label} must not be able to call ${name}`);
        assert.strictEqual(r.error, "Not authorized.", `${label} → ${name} returns a generic authorization error`);
      }
    }
    __setBackupIdentityResolverForTests(async () => null, prisma);
    assert.strictEqual((await actions.createManualBackupAction()).success, false, "unauthenticated caller rejected");
    assert.strictEqual(await prisma.backupRecord.count(), backupCountBeforeRbac, "no backup was created by unauthorized callers");
    assert.strictEqual(await prisma.restoreRequest.count(), 0, "no restore request was created by unauthorized callers");
    console.log("  ✅ PASS: G4 ADMIN / RESELLER / CUSTOMER / unauthenticated callers are denied on all 11 actions");

    // G5a. Requester gates: verified email, fresh sign-in, own unexpired session (checked in the DATABASE).
    const flow = makeFlowDeps(ctx);
    const target = first.recordId!;
    const other = offsiteFailed.recordId!;
    const requestsBeforeGates = await prisma.restoreRequest.count();
    const unverified = await createRestoreRequest(flow, C, target);
    assert.ok(!unverified.ok && unverified.reason === "EMAIL_NOT_VERIFIED", `unverified email refused (${!unverified.ok ? unverified.reason : "ok"})`);
    await ensureSession(prisma, "session-A-stale", superA, { createdAt: new Date(Date.now() - 13 * 60 * 60 * 1000) });
    const staleSession = await createRestoreRequest(flow, { ...A, sessionId: "session-A-stale" }, target);
    assert.ok(!staleSession.ok && staleSession.reason === "SESSION_NOT_FRESH", "a sign-in older than 12 h is refused");
    await ensureSession(prisma, "session-A-expired", superA, { expiresAt: new Date(Date.now() - 1000) });
    const expiredSession = await createRestoreRequest(flow, { ...A, sessionId: "session-A-expired" }, target);
    assert.ok(!expiredSession.ok && expiredSession.reason === "SESSION_NOT_FRESH", "an expired session is refused");
    const foreignSession = await createRestoreRequest(flow, { ...A, sessionId: B.sessionId }, target);
    assert.ok(!foreignSession.ok && foreignSession.reason === "SESSION_NOT_FRESH", "another user's session is refused");
    const missingSession = await createRestoreRequest(flow, { ...A, sessionId: "no-such-session" }, target);
    assert.ok(!missingSession.ok && missingSession.reason === "SESSION_NOT_FRESH", "an unknown session is refused");
    const shortWindow = await createRestoreRequest(makeFlowDeps(ctx, { env: { ...env, BACKUP_RESTORE_SESSION_MAX_AGE_MINUTES: "1" } }), { ...A, sessionId: "session-A-stale" }, target);
    assert.ok(!shortWindow.ok && shortWindow.reason === "SESSION_NOT_FRESH", "the freshness window is configurable");
    assert.strictEqual(await prisma.restoreRequest.count(), requestsBeforeGates, "no request row is created when a gate refuses");
    await prisma.user.update({ where: { id: superA }, data: { emailVerified: false } });
    const aUnverified = await createRestoreRequest(flow, A, target);
    assert.ok(!aUnverified.ok && aUnverified.reason === "EMAIL_NOT_VERIFIED", "verification is read from the database, not the session");
    await prisma.user.update({ where: { id: superA }, data: { emailVerified: true } });
    console.log("  ✅ PASS: G5a restore requests need a verified email and a fresh (≤12 h, configurable), unexpired session of the requester");

    // G5b. An admin email change resets verification (SUPER_ADMIN and self-edits included), is audited,
    //      and a restore cannot proceed with the changed, unverified address.
    const snapshotOf = async (id: string) => {
      const u = await prisma.user.findUniqueOrThrow({ where: { id } });
      return { name: u.name, email: u.email, phone: u.phone, emailVerified: u.emailVerified };
    };
    const verifiedAt = new Date("2026-09-01T00:00:00Z");
    await prisma.user.update({ where: { id: superA }, data: { emailVerified: true, emailVerifiedAt: verifiedAt } });
    // Name-only edit and a role rewrite (the statements roleActions uses) keep verification.
    await applyAdminUserProfileUpdate(prisma, { actorId: superA, userId: superA, existing: await snapshotOf(superA), input: { name: "itest SUPER_ADMIN renamed" } });
    const superRole = await prisma.role.findUniqueOrThrow({ where: { name: "SUPER_ADMIN" } });
    await prisma.$transaction([prisma.userRole.deleteMany({ where: { userId: superA } }), prisma.userRole.create({ data: { userId: superA, roleId: superRole.id } })]);
    const afterNameRole = await prisma.user.findUniqueOrThrow({ where: { id: superA } });
    assert.strictEqual(afterNameRole.emailVerified, true, "name/role changes keep verification");
    assert.strictEqual(afterNameRole.emailVerifiedAt?.toISOString(), verifiedAt.toISOString(), "verification timestamp kept");
    // Self-edit of the email by the SUPER_ADMIN.
    const auditsBefore = await prisma.auditLog.count({ where: { entityId: superA, action: { in: ["USER_UPDATED", "USER_EMAIL_VERIFICATION_RESET"] } } });
    await applyAdminUserProfileUpdate(prisma, { actorId: superA, userId: superA, existing: await snapshotOf(superA), input: { email: "attacker.inbox@test.bitoron.bd" } });
    const afterSelfChange = await prisma.user.findUniqueOrThrow({ where: { id: superA } });
    assert.strictEqual(afterSelfChange.email, "attacker.inbox@test.bitoron.bd");
    assert.strictEqual(afterSelfChange.emailVerified, false, "self email change resets verification");
    assert.strictEqual(afterSelfChange.emailVerifiedAt, null, "self email change clears the verification timestamp");
    const resetAudit = await prisma.auditLog.findFirst({ where: { entityId: superA, action: "USER_EMAIL_VERIFICATION_RESET" }, orderBy: { createdAt: "desc" } });
    assert.ok(resetAudit, "USER_EMAIL_VERIFICATION_RESET audited");
    assert.strictEqual((resetAudit.details as Record<string, unknown>).previousEmailVerified, true);
    assert.strictEqual((resetAudit.details as Record<string, unknown>).selfEdit, true);
    const updatedAudit = await prisma.auditLog.findFirst({ where: { entityId: superA, action: "USER_UPDATED" }, orderBy: { createdAt: "desc" } });
    assert.strictEqual((updatedAudit!.details as Record<string, unknown>).emailVerificationReset, true, "USER_UPDATED records the reset");
    assert.strictEqual(await prisma.auditLog.count({ where: { entityId: superA, action: { in: ["USER_UPDATED", "USER_EMAIL_VERIFICATION_RESET"] } } }), auditsBefore + 2);
    assert.ok(!JSON.stringify([resetAudit.details, updatedAudit!.details]).includes("attacker.inbox"), "audit rows never contain the email addresses");
    // Restore cannot proceed with the changed, unverified address — and nothing is sent to it.
    const requestsBeforeChangedEmail = await prisma.restoreRequest.count();
    const mailsBeforeChangedEmail = ctx.mails.length;
    const changedEmailRequest = await createRestoreRequest(flow, A, target);
    assert.ok(!changedEmailRequest.ok && changedEmailRequest.reason === "EMAIL_NOT_VERIFIED", "restore refused after the email change");
    assert.strictEqual(await prisma.restoreRequest.count(), requestsBeforeChangedEmail, "no restore request created");
    assert.ok(!ctx.mails.slice(mailsBeforeChangedEmail).some((m) => m.to === "attacker.inbox@test.bitoron.bd"), "nothing is sent to the unverified address");
    // Another SUPER_ADMIN changing a SUPER_ADMIN's email gets the same treatment.
    await prisma.user.update({ where: { id: superB }, data: { emailVerified: true, emailVerifiedAt: verifiedAt } });
    await applyAdminUserProfileUpdate(prisma, { actorId: superA, userId: superB, existing: await snapshotOf(superB), input: { email: "other.inbox@test.bitoron.bd" } });
    const bAfter = await prisma.user.findUniqueOrThrow({ where: { id: superB } });
    assert.ok(bAfter.emailVerified === false && bAfter.emailVerifiedAt === null, "SUPER_ADMIN → SUPER_ADMIN email change resets verification");
    const bReset = await prisma.auditLog.findFirst({ where: { entityId: superB, action: "USER_EMAIL_VERIFICATION_RESET" }, orderBy: { createdAt: "desc" } });
    assert.strictEqual((bReset!.details as Record<string, unknown>).selfEdit, false);
    // Restore the fixtures (as if both owners re-verified their original addresses).
    await prisma.user.update({ where: { id: superA }, data: { name: "itest SUPER_ADMIN", email: "super.a@test.bitoron.bd", emailVerified: true, emailVerifiedAt: verifiedAt } });
    await prisma.user.update({ where: { id: superB }, data: { email: "super.b@test.bitoron.bd", emailVerified: true, emailVerifiedAt: verifiedAt } });
    console.log("  ✅ PASS: G5b admin email changes (self and SUPER_ADMIN→SUPER_ADMIN) reset verification, are audited without addresses, and block restore");

    // G5. Code binding, ownership, replay, hash never reaches the client, refresh recovery.
    const mailsBeforeRequest = ctx.mails.length;
    const created = await createRestoreRequest(flow, A, target);
    assert.ok(created.ok, !created.ok ? created.message : "");
    const reqId = created.ok ? created.request.id : "";
    const alerts = ctx.mails.slice(mailsBeforeRequest).filter((m) => m.template === "restore-request-alert" && m.relatedId === reqId);
    const alerted = alerts.map((m) => m.to).sort();
    assert.ok(alerted.includes("alerts@test.bitoron.bd"), "owner/alert address notified");
    assert.ok(alerted.includes("super.b@test.bitoron.bd"), "other SUPER_ADMINs notified");
    assert.ok(!alerted.includes("super.a@test.bitoron.bd"), "the requester is not the alert recipient");
    for (const m of alerts) {
      assert.ok(!/\b\d{8}\b/.test(m.text + m.html), "alert contains no authorization code");
      assert.ok(!/https?:\/\/|<a\s/i.test(m.text + m.html), "alert contains no links");
      assert.ok(m.text.includes("203.0.113.10"), "alert shows the requester's IP");
    }
    const blocked = await createRestoreRequest(flow, B, target);
    assert.ok(!blocked.ok && blocked.reason === "ACTIVE_REQUEST_EXISTS", "only one active request at a time");
    const sent = await sendRestoreCode(flow, A, reqId);
    assert.ok(sent.ok, !sent.ok ? sent.message : "");
    const code = codeFromMail(ctx, reqId);
    const codeMail = ctx.mails.at(-1)!;
    assert.strictEqual(codeMail.template, "restore-authorization-code");
    assert.strictEqual(codeMail.to, "super.a@test.bitoron.bd", "code goes to the requester's verified account email");
    assert.ok(!codeMail.html.includes(TEST_SECRET));
    assert.ok(!/https?:\/\/|<a\s/i.test(codeMail.text + codeMail.html), "authorization email contains no links");
    const storedAfterSend = await prisma.restoreRequest.findUniqueOrThrow({ where: { id: reqId } });
    assert.ok(storedAfterSend.codeHash && !storedAfterSend.codeHash.includes(code), "only a keyed hash is stored");

    __setBackupIdentityResolverForTests(async () => ({ id: superA, email: A.email, sessionId: A.sessionId }), prisma);
    const status = await actions.getRestoreStatusAction(reqId);
    assert.ok(status.success);
    const row = await prisma.restoreRequest.findUniqueOrThrow({ where: { id: reqId } });
    assert.ok(sessionBindingSafe(JSON.stringify(status), [row.codeHash, row.codeSalt, row.sessionBinding]), "status action never returns hash/salt/binding");
    const active = await actions.getActiveRestoreAction();
    assert.ok(active.success && active.data.mine?.id === reqId, "active request recoverable after browser refresh");

    assert.strictEqual((await verifyRestoreCodeForRequest(flow, B, reqId, code)).ok, false, "another SUPER_ADMIN cannot use the code");
    const otherSession = await verifyRestoreCodeForRequest(flow, A2, reqId, code);
    assert.ok(!otherSession.ok && otherSession.reason === "NOT_AUTHORIZED", "another session of the same SUPER_ADMIN cannot use the code");
    const abortOtherSession = await abortRestoreRequest(flow, A2, reqId);
    assert.ok(!abortOtherSession.ok && abortOtherSession.reason === "NOT_AUTHORIZED", "another session cannot cancel the request");
    const abortOtherAdmin = await abortRestoreRequest(flow, B, reqId);
    assert.ok(!abortOtherAdmin.ok && abortOtherAdmin.reason === "NOT_AUTHORIZED", "another SUPER_ADMIN cannot cancel the request");
    const claimOtherAdmin = await claimRestoreExecution(flow, B, reqId);
    assert.ok(!claimOtherAdmin.ok, "another SUPER_ADMIN cannot begin the request");
    await prisma.restoreRequest.update({ where: { id: reqId }, data: { backupId: other } });
    const tampered = await verifyRestoreCodeForRequest(flow, A, reqId, code);
    assert.ok(!tampered.ok && tampered.reason === "INVALID_CODE", "code bound to the original backup");
    await prisma.restoreRequest.update({ where: { id: reqId }, data: { backupId: target } });
    const good = await verifyRestoreCodeForRequest(flow, A, reqId, code);
    assert.ok(good.ok, !good.ok ? good.message : "");
    const afterVerify = await prisma.restoreRequest.findUniqueOrThrow({ where: { id: reqId } });
    assert.strictEqual(afterVerify.codeHash, null, "hash cleared once consumed");
    const replay = await verifyRestoreCodeForRequest(flow, A, reqId, code);
    assert.ok(!replay.ok && replay.reason === "WRONG_STATE", "code cannot be replayed");
    console.log("  ✅ PASS: G5 code bound to requester/session/backup; ownership enforced; no replay; no hash/salt to client; resumable after refresh");

    // G6. Stale authorization expires; duplicate claims execute once; abort vs claim race.
    await prisma.restoreRequest.update({ where: { id: reqId }, data: { authorizedUntil: new Date(Date.now() - 1000) } });
    const stale = await claimRestoreExecution(flow, A, reqId);
    assert.ok(!stale.ok && stale.reason === "EXPIRED", "stale authorization cannot be claimed");
    assert.strictEqual((await prisma.restoreRequest.findUniqueOrThrow({ where: { id: reqId } })).status, "EXPIRED");
    const expiredTrail = await trailFor(prisma, reqId);
    assert.ok(expiredTrail, "RESTORE_AUTHORIZATION_TRAIL written when the request expires");
    assert.strictEqual(expiredTrail.details.finalStatus, "EXPIRED");
    const expiredEvents = (expiredTrail.details.events as Array<{ event: string }>).map((e) => e.event);
    for (const e of ["REQUEST_CREATED", "REQUEST_ALERT_SENT", "CODE_SENT", "CODE_VERIFIED", "REQUEST_EXPIRED"]) assert.ok(expiredEvents.includes(e), `trail includes ${e}`);
    assert.deepStrictEqual(expiredTrail.details.ipAddresses, ["203.0.113.10"], "trail records the request IP");
    assert.strictEqual(expiredTrail.ipAddress, "203.0.113.10");
    const expiredTrailText = JSON.stringify(expiredTrail);
    assert.ok(!expiredTrailText.includes(code) && !expiredTrailText.includes(TEST_SECRET), "trail has no code or secret");
    assert.ok(sessionBindingSafe(expiredTrailText, [afterVerify.sessionBinding, storedAfterSend.codeHash, storedAfterSend.codeSalt, A.sessionId]), "trail has no hash, salt, binding or session id");

    const authorize = async (actor: RestoreActor, backupRecordId: string) => {
      const c = await createRestoreRequest(flow, actor, backupRecordId);
      assert.ok(c.ok, !c.ok ? c.message : "");
      const id = c.ok ? c.request.id : "";
      assert.ok((await sendRestoreCode(flow, actor, id)).ok);
      assert.ok((await verifyRestoreCodeForRequest(flow, actor, id, codeFromMail(ctx, id))).ok);
      return id;
    };
    const raceId = await authorize(A, target);
    const claims = await Promise.all([1, 2, 3, 4, 5].map(() => claimRestoreExecution(flow, A, raceId)));
    assert.strictEqual(claims.filter((c) => c.ok).length, 1, "exactly one claim succeeds");
    const abortAfterClaim = await flow.prisma.restoreRequest.updateMany({ where: { id: raceId, status: { in: ["PENDING_CODE", "CODE_VERIFIED"] } }, data: { status: "ABORTED" } });
    assert.strictEqual(abortAfterClaim.count, 0, "abort cannot win after claim");
    // Emergency backup failure blocks the restore (G7) — run the claimed request with a failing emergency backup.
    const countsBeforeBlocked = await tableCounts(prisma);
    const blockedRun = await executeRestoreRequest({ ...flow, emergencyBackupImpl: async () => ({ ok: false, busy: false, backupId: null, recordId: null, status: "FAILED", recoverable: false, snapshotConsistent: false, offsiteStatus: null, failureStage: "DUMP", error: "simulated" }) }, raceId);
    assert.strictEqual(blockedRun?.status, "FAILED");
    assert.strictEqual(blockedRun?.failureStage, "EMERGENCY_BACKUP");
    const secondRun = await executeRestoreRequest(flow, raceId);
    assert.strictEqual(secondRun?.status, "FAILED", "a finished request never executes again");
    console.log("  ✅ PASS: G6 stale authorization expires; 5 parallel claims → 1; claimed request cannot be aborted or re-run");

    // G7. Emergency backup that is not RECOVERABLE (e.g. JSON-only / VERIFIED) blocks restore.
    const jsonOnlyId = await authorize(A, target);
    assert.ok((await claimRestoreExecution(flow, A, jsonOnlyId)).ok);
    const legacy = await prisma.backupRecord.create({ data: { timestampId: `legacy-json-${Date.now()}`, type: "PRE_RESTORE", status: "COMPLETED", jsonBackupFile: "x.json" } });
    const jsonOnlyRun = await executeRestoreRequest(
      { ...flow, emergencyBackupImpl: async () => ({ ok: true, busy: false, backupId: legacy.timestampId, recordId: legacy.id, status: "COMPLETED", recoverable: true, snapshotConsistent: true, offsiteStatus: null, failureStage: null, error: null }) },
      jsonOnlyId,
    );
    assert.strictEqual(jsonOnlyRun?.status, "FAILED");
    assert.strictEqual(jsonOnlyRun?.failureStage, "EMERGENCY_BACKUP", "a JSON-only emergency backup is never accepted");
    const failedTrail = await trailFor(prisma, jsonOnlyId);
    assert.ok(failedTrail && failedTrail.details.finalStatus === "FAILED" && failedTrail.details.failureStage === "EMERGENCY_BACKUP", "trail written for a blocked restore");
    assert.ok(failedTrail.details.claimedAt && failedTrail.details.codeVerifiedAt, "trail records verification and claim times");
    const bookkeeping = ["BackupRecord", "RestoreRequest", "BackupJobLock", "AuditLog", "EmailLog"];
    assert.deepStrictEqual(
      Object.entries(await tableCounts(prisma)).filter(([t]) => !bookkeeping.includes(t)),
      Object.entries(countsBeforeBlocked).filter(([t]) => !bookkeeping.includes(t)),
      "application data untouched when blocked",
    );
    console.log("  ✅ PASS: G7 failed or non-recoverable (JSON-only) emergency backup blocks the restore; data untouched");

    // G8. Attempt counter race: 10 parallel wrong codes consume at most 5 attempts, then abort.
    const attemptReq = await createRestoreRequest(flow, A, target);
    assert.ok(attemptReq.ok);
    const attemptId = attemptReq.ok ? attemptReq.request.id : "";
    assert.ok((await sendRestoreCode(flow, A, attemptId)).ok);
    const realCode = codeFromMail(ctx, attemptId);
    const wrong = realCode === "00000000" ? "00000001" : "00000000";
    const guesses = await Promise.all(Array.from({ length: 10 }, () => verifyRestoreCodeForRequest(flow, A, attemptId, wrong)));
    assert.ok(guesses.every((g) => !g.ok));
    const attemptRow = await prisma.restoreRequest.findUniqueOrThrow({ where: { id: attemptId } });
    assert.strictEqual(attemptRow.codeAttempts, 5, "no more than 5 attempts were consumed");
    assert.strictEqual(attemptRow.status, "ABORTED");
    // Exactly 5 guesses consume an attempt: 4 are INVALID_CODE and the 5th exhausts the request. The other 5 never
    // consume one (they are refused as exhausted/aborted), so no guess beyond the limit is ever compared.
    assert.strictEqual(guesses.filter((g) => !g.ok && g.reason === "INVALID_CODE").length, 4, "exactly 4 guesses were compared and rejected before the limit");
    assert.strictEqual((await verifyRestoreCodeForRequest(flow, A, attemptId, realCode)).ok, false, "correct code no longer works after abort");
    const abortTrail = await trailFor(prisma, attemptId);
    assert.ok(abortTrail && abortTrail.details.finalStatus === "ABORTED" && abortTrail.details.codeAttempts === 5, "trail written for the aborted request");
    // Attempts are per request: resending a code does not reset them.
    const resendReq = await createRestoreRequest(flow, A, target);
    assert.ok(resendReq.ok);
    const resendId = resendReq.ok ? resendReq.request.id : "";
    assert.ok((await sendRestoreCode(flow, A, resendId)).ok);
    for (let i = 0; i < 4; i++) assert.ok(!(await verifyRestoreCodeForRequest(flow, A, resendId, wrong)).ok);
    await prisma.restoreRequest.update({ where: { id: resendId }, data: { lastCodeSentAt: new Date(Date.now() - 120000) } });
    assert.ok((await sendRestoreCode(flow, A, resendId)).ok, "resend allowed after the cooldown");
    const fifth = await verifyRestoreCodeForRequest(flow, A, resendId, wrong);
    assert.ok(!fifth.ok && fifth.reason === "TOO_MANY_ATTEMPTS", "the 5th wrong guess after a resend still exhausts the request");
    console.log("  ✅ PASS: G8 10 parallel wrong codes consume exactly 5 attempts and abort; resends do not reset attempts; trail written");

    // G9. Failed email delivery closes the request instead of blocking future restores.
    ctx.mailFail.value = true;
    const mailsBeforeMailReq = ctx.mails.length;
    const mailReq = await createRestoreRequest(flow, A, target);
    assert.ok(mailReq.ok, "request creation still succeeds when every alert delivery fails");
    const mailId = mailReq.ok ? mailReq.request.id : "";
    const alertAttempts = ctx.mails.slice(mailsBeforeMailReq).filter((m) => m.template === "restore-request-alert" && m.relatedId === mailId);
    assert.ok(alertAttempts.length >= 2, "every alert recipient was attempted despite the failures");
    const mailRes = await sendRestoreCode(flow, A, mailId);
    assert.ok(!mailRes.ok && mailRes.reason === "EMAIL_SEND_FAILED");
    assert.strictEqual((await prisma.restoreRequest.findUniqueOrThrow({ where: { id: mailId } })).status, "FAILED");
    ctx.mailFail.value = false;

    // G9b. The alert failure is recorded with non-identifying counts in the external log AND the durable trail.
    const mailLog = fs
      .readFileSync(path.join(root, "restore_log.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l))
      .filter((e) => e.requestId === mailId);
    assert.deepStrictEqual(mailLog.map((e) => e.event), ["REQUEST_CREATED", "REQUEST_ALERT_FAILED", "CODE_SEND_FAILED"], "restore log order is unchanged");
    const expectedDelivery = { recipientsNotified: 0, recipientsFailed: alertAttempts.length, skipped: null };
    assert.deepStrictEqual(mailLog[1].details, expectedDelivery, "restore log keeps the alert delivery counts");
    const mailTrail = await trailFor(prisma, mailId);
    assert.ok(mailTrail, "authorization trail written for the failed request");
    const trailAlert = (mailTrail.details.events as Array<Record<string, unknown>>).find((e) => e.event === "REQUEST_ALERT_FAILED");
    assert.ok(trailAlert, "trail records REQUEST_ALERT_FAILED");
    assert.ok(typeof trailAlert.at === "string", "trail event keeps its timestamp");
    assert.deepStrictEqual(Object.keys(trailAlert).sort(), ["at", "event", "recipientsFailed", "recipientsNotified", "skipped"], "trail keeps exactly the delivery counts — nothing else");
    assert.deepStrictEqual(
      { recipientsNotified: trailAlert.recipientsNotified, recipientsFailed: trailAlert.recipientsFailed, skipped: trailAlert.skipped },
      expectedDelivery,
      "trail delivery counts match the restore log",
    );
    assert.ok(!JSON.stringify(trailAlert).includes("@"), "trail alert entry contains no email address");
    const otherEvents = (mailTrail.details.events as Array<Record<string, unknown>>).filter((e) => e.event !== "REQUEST_ALERT_FAILED");
    assert.ok(otherEvents.every((e) => !("recipientsFailed" in e)), "delivery counts only on alert events");
    console.log("  ✅ PASS: G9b alert delivery failure recorded as REQUEST_ALERT_FAILED with counts in the restore log and the durable trail; no addresses");
    const afterMail = await createRestoreRequest(flow, A, target);
    assert.ok(afterMail.ok, "a new request can be created after a delivery failure");
    await prisma.restoreRequest.updateMany({ where: { id: afterMail.ok ? afterMail.request.id : "" }, data: { status: "ABORTED" } });
    const limited = await createRestoreRequest(makeFlowDeps(ctx, { env: { ...env, BACKUP_RESTORE_REQUESTS_PER_HOUR: "1" } }), A, target);
    assert.ok(!limited.ok && limited.reason === "RATE_LIMITED", "database-counted per-requester rate limit applies");
    console.log("  ✅ PASS: G9 failed code delivery never leaves a blocking request; DB-backed request rate limit enforced");

    // G10. Lease expiry resolution.
    const leaseReq = await prisma.restoreRequest.create({ data: { backupId: target, requestedBy: superA, status: "RESTORING", executionLeaseUntil: new Date(Date.now() - 1000) } });
    const postReq = await prisma.restoreRequest.create({ data: { backupId: target, requestedBy: superA, status: "POST_CHECKS", executionLeaseUntil: new Date(Date.now() - 1000), restoreCommittedAt: new Date() } });
    await expireStaleRestoreRequests(flow);
    assert.strictEqual((await prisma.restoreRequest.findUniqueOrThrow({ where: { id: leaseReq.id } })).status, "FAILED", "uncommitted lost executor → FAILED (rolled back)");
    assert.strictEqual((await prisma.restoreRequest.findUniqueOrThrow({ where: { id: postReq.id } })).status, "UNKNOWN_RECOVERY_REQUIRED", "committed lost executor → UNKNOWN");
    console.log("  ✅ PASS: G10 lapsed executor leases resolve to FAILED (uncommitted) / UNKNOWN_RECOVERY_REQUIRED (committed)");

    // Snapshot to restore to for G11–G13.
    const snapshot = await runBackupJob(makeBackupDeps(ctx), { type: "MANUAL", createdBy: superA });
    assert.ok(snapshot.ok);
    const snapManifest = JSON.parse(fs.readFileSync(backupFilePath(root, snapshot.backupId!, MANIFEST_FILENAME), "utf8"));
    const expectedRows = Object.fromEntries(snapManifest.tables.map((t: { name: string; dataRows: number }) => [t.name, t.dataRows]));

    // G11. Restore failure mid-transaction (after DROP) rolls back completely.
    await prisma.$executeRawUnsafe(`INSERT INTO "Category" ("id","name","slug","updatedAt") VALUES ('itest-cat-after-snapshot','After snapshot','itest-after-snapshot', now())`);
    const midCounts = await tableCounts(prisma);
    const midId = await authorize(A, snapshot.recordId!);
    assert.ok((await claimRestoreExecution(flow, A, midId)).ok);
    const midRun = await executeRestoreRequest({ ...flow, restoreHooks: { onStage: (s) => { if (s === "dropped") throw new Error("simulated failure after dropping live tables"); } } }, midId);
    assert.strictEqual(midRun?.status, "FAILED");
    assert.strictEqual(midRun?.failureStage, "RESTORE");
    assert.ok(midRun?.restoreCommitted === false);
    const afterMid = await tableCounts(prisma);
    for (const [t, n] of Object.entries(midCounts)) {
      if (["BackupRecord", "RestoreRequest", "AuditLog", "EmailLog", "BackupJobLock", "SystemSetting"].includes(t)) continue;
      assert.strictEqual(afterMid[t], n, `table ${t} unchanged after rolled-back restore`);
    }
    assert.ok(await prisma.category.findUnique({ where: { id: "itest-cat-after-snapshot" } }), "post-snapshot row still present → transaction rolled back");
    console.log("  ✅ PASS: G11 failure after DROP inside the restore transaction rolls back completely");

    // G11b. A live application table that is NOT in the backup blocks the restore before anything is dropped.
    await prisma.$executeRawUnsafe(`CREATE TABLE public."ItestUnbackedTable" ("id" text PRIMARY KEY)`);
    await prisma.$executeRawUnsafe(`INSERT INTO public."ItestUnbackedTable" ("id") VALUES ('keep-me')`);
    try {
      const extraCounts = await tableCounts(prisma);
      const extraId = await authorize(A, snapshot.recordId!);
      assert.ok((await claimRestoreExecution(flow, A, extraId)).ok);
      const extraRun = await executeRestoreRequest(flow, extraId);
      assert.strictEqual(extraRun?.status, "FAILED", `restore must refuse, got ${extraRun?.status}: ${extraRun?.failureReason}`);
      assert.strictEqual(extraRun?.failureStage, "RESTORE");
      assert.ok(extraRun?.restoreCommitted === false);
      assert.ok(/ItestUnbackedTable/.test(extraRun?.failureReason ?? ""), `failure names the unbacked table: ${extraRun?.failureReason}`);
      const kept = await prisma.$queryRawUnsafe<Array<{ n: number }>>(`SELECT count(*)::int AS n FROM public."ItestUnbackedTable"`);
      assert.strictEqual(kept[0].n, 1, "unbacked table and its row survive");
      const afterExtra = await tableCounts(prisma);
      for (const [t, n] of Object.entries(extraCounts)) {
        if (["BackupRecord", "RestoreRequest", "AuditLog", "EmailLog", "BackupJobLock", "SystemSetting"].includes(t)) continue;
        assert.strictEqual(afterExtra[t], n, `table ${t} unchanged after refused restore`);
      }
    } finally {
      await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS public."ItestUnbackedTable"`);
    }
    console.log("  ✅ PASS: G11b a live table missing from the backup blocks the restore before any DROP; data unchanged");

    // G12. Health-check failure prevents COMPLETED.
    ctx.httpStatus.value = 500;
    const hcId = await authorize(A, snapshot.recordId!);
    assert.ok((await claimRestoreExecution(flow, A, hcId)).ok);
    const claimedRow = await prisma.restoreRequest.findUniqueOrThrow({ where: { id: hcId } });
    // G12b: hold the transaction open 1.5 s after the swap, just before the commit marker is written.
    const markerDelayMs = 1500;
    let swapFinishedAt = 0;
    const hcRun = await executeRestoreRequest(
      {
        ...flow,
        restoreHooks: {
          onStage: async (s) => {
            if (s !== "moved") return;
            await new Promise((res) => setTimeout(res, markerDelayMs));
            swapFinishedAt = Date.now();
          },
        },
      },
      hcId,
    );
    assert.strictEqual(hcRun?.status, "RESTORED_HEALTH_CHECK_FAILED", "never COMPLETED when health checks fail");
    assert.strictEqual(hcRun?.restoreCommitted, true);
    ctx.httpStatus.value = 200;
    console.log("  ✅ PASS: G12 committed restore with failing health checks ends RESTORED_HEALTH_CHECK_FAILED, not COMPLETED");

    const hcRow = await prisma.restoreRequest.findUniqueOrThrow({ where: { id: hcId } });
    assert.ok(swapFinishedAt > 0, "the moved hook ran");
    assert.ok(hcRow.restoreCommittedAt, "restoreCommittedAt set");
    // Same host clock; 250 ms allows for timestamp rounding between Node and PostgreSQL.
    assert.ok(
      hcRow.restoreCommittedAt!.getTime() >= swapFinishedAt - 250,
      `restoreCommittedAt (${hcRow.restoreCommittedAt!.toISOString()}) is after the swap finished (${new Date(swapFinishedAt).toISOString()}), not the transaction start`,
    );
    assert.ok(
      hcRow.restoreCommittedAt!.getTime() - hcRow.startedAt!.getTime() >= markerDelayMs,
      "restoreCommittedAt is at least the in-transaction delay after startedAt",
    );
    assert.strictEqual(hcRow.startedAt?.getTime(), claimedRow.startedAt?.getTime(), "startedAt unchanged by execution (still the claim time)");
    assert.strictEqual(hcRow.startedAt?.getTime(), hcRow.claimedAt?.getTime(), "startedAt equals claimedAt");
    console.log("  ✅ PASS: G12b restoreCommittedAt records the actual completion time; startedAt is unchanged");

    // G13. Full successful restore through the server actions (UI path).
    await ensureSessions(); // G12 committed a restore, which cleared Session data
    await prisma.$executeRawUnsafe(`INSERT INTO "Category" ("id","name","slug","updatedAt") VALUES ('itest-cat-2','After snapshot 2','itest-after-snapshot-2', now())`);
    const recordsBefore = await prisma.backupRecord.count();
    __setBackupIdentityResolverForTests(async () => ({ id: superA, email: A.email, sessionId: A.sessionId }), prisma);
    const reqA = await actions.requestRestoreAction(snapshot.recordId!);
    assert.ok(reqA.success, !reqA.success ? reqA.error : "");
    const uiId = reqA.success ? reqA.request.id : "";
    assert.ok(!JSON.stringify(reqA).match(/codeHash|codeSalt|sessionBinding/), "action payload has no secret fields");
    const verA = await actions.verifyRestoreCodeAction(uiId, codeFromMail(ctx, uiId));
    assert.ok(verA.success, !verA.success ? verA.error : "");
    const [beginA, beginDup] = await Promise.all([actions.beginRestoreAction(uiId), actions.beginRestoreAction(uiId)]);
    assert.strictEqual([beginA, beginDup].filter((r) => r.success).length, 1, "double-click begins exactly once");
    const finalStatus = await waitForTerminal(prisma, uiId);
    const finalRow = await prisma.restoreRequest.findUniqueOrThrow({ where: { id: uiId } });
    assert.strictEqual(finalStatus, "COMPLETED", `restore ended ${finalStatus}: ${finalRow.failureReason}`);
    // The status turns COMPLETED first; the executor then appends its post-commit AuditLog rows
    // (RESTORE_COMPLETED, then RESTORE_AUTHORIZATION_TRAIL). Wait for the last one before counting.
    for (let waited = 0; !(await trailFor(prisma, uiId)); waited += 250) {
      if (waited > 30000) throw new Error("authorization trail was not written within 30 s of COMPLETED");
      await new Promise((res) => setTimeout(res, 250));
    }
    const restored = await tableCounts(prisma);
    for (const [t, n] of Object.entries(expectedRows)) {
      if (["BackupRecord", "RestoreRequest", "BackupJobLock"].includes(t)) continue;
      // After the commit the executor appends exactly two AuditLog rows: RESTORE_COMPLETED and RESTORE_AUTHORIZATION_TRAIL.
      const expected = t === "AuditLog" ? (n as number) + 2 : n;
      assert.strictEqual(restored[t], expected, `restored ${t} rows match the backup`);
    }
    assert.ok(await prisma.auditLog.findFirst({ where: { action: "RESTORE_COMPLETED", entityId: uiId } }), "post-restore AuditLog mirror written");
    assert.strictEqual(await prisma.category.findUnique({ where: { id: "itest-cat-2" } }), null, "post-snapshot data is gone after restore");
    assert.ok(await prisma.restoreRequest.findUnique({ where: { id: uiId } }), "bookkeeping RestoreRequest kept live");
    assert.ok((await prisma.backupRecord.count()) >= recordsBefore + 1, "bookkeeping BackupRecord rows kept (plus the emergency backup)");
    assert.ok(finalRow.emergencyBackupId, "emergency backup recorded");
    const emergency = await prisma.backupRecord.findUniqueOrThrow({ where: { id: finalRow.emergencyBackupId! } });
    assert.strictEqual(emergency.type, "PRE_RESTORE");
    assert.ok(["RECOVERABLE", "RESTORE_TESTED"].includes(emergency.status), "emergency backup is RECOVERABLE");
    const logText = fs.readFileSync(path.join(root, "restore_log.jsonl"), "utf8");
    const events = logText.trim().split("\n").map((l) => JSON.parse(l)).filter((e) => e.requestId === uiId).map((e) => e.event);
    for (const e of ["REQUEST_CREATED", "CODE_SENT", "CODE_VERIFIED", "EXECUTION_CLAIMED", "EMERGENCY_BACKUP_STARTED", "EMERGENCY_BACKUP_COMPLETED", "RESTORE_STARTED", "RESTORE_COMMITTED", "HEALTH_CHECK_RESULT", "RESTORE_COMPLETED"]) {
      assert.ok(events.includes(e), `external restore log contains ${e}`);
    }
    assert.ok(events.indexOf("RESTORE_STARTED") < events.indexOf("RESTORE_COMMITTED"), "RESTORE_STARTED written before the destructive step");
    assert.ok(!/codeHash|codeSalt|sessionBinding|\b\d{8}\b.*CODE/.test(logText.replace(/"timestamp":"[^"]*"/g, "")), "restore log contains no codes/hashes");
    // The authorization trail survives the restore it records (written after the commit).
    const survivingTrail = await trailFor(prisma, uiId);
    assert.ok(survivingTrail, "RESTORE_AUTHORIZATION_TRAIL present in the restored AuditLog");
    assert.strictEqual(survivingTrail.details.finalStatus, "COMPLETED");
    assert.ok(survivingTrail.details.restoreCommittedAt && survivingTrail.details.codeVerifiedAt && survivingTrail.details.claimedAt, "trail records verify, claim and commit");
    const trailEvents = (survivingTrail.details.events as Array<{ event: string }>).map((e) => e.event);
    for (const e of ["REQUEST_CREATED", "CODE_SENT", "CODE_VERIFIED", "EXECUTION_CLAIMED", "RESTORE_COMMITTED", "RESTORE_COMPLETED"]) assert.ok(trailEvents.includes(e), `surviving trail includes ${e}`);
    assert.ok(!/codeHash|codeSalt|sessionBinding|session-A-1/.test(JSON.stringify(survivingTrail)), "surviving trail contains no secrets or session ids");
    assert.strictEqual(
      await prisma.auditLog.count({ where: { action: "RESTORE_REQUESTED", entityId: uiId } }),
      0,
      "the pre-restore AuditLog rows for this request were replaced by the restore — which is why the trail is written afterwards",
    );
    console.log("  ✅ PASS: G13 full restore via actions: once-only begin, emergency backup, exact row counts, bookkeeping kept, external log complete, authorization trail survives the restore");
  } finally {
    try {
      __setBackupIdentityResolverForTests(null);
      __setBackupDepsOverridesForTests(null);
    } catch {
      // ignore
    }
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
    fs.rmSync(root, { recursive: true, force: true });
  }
}
