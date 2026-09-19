import fs from "fs";
import { Prisma, type BackupRecord, type PrismaClient, type RestoreRequest } from "@prisma/client";
import { runBackupJob, verifyBackupRecordJob, type BackupJobDeps, type BackupJobResult } from "./backupJob";
import { readBackupConfig, restoreConfigurationBlockers } from "./config";
import { runPostRestoreHealthChecks, type HealthCheckResult } from "./healthChecks";
import { acquireJobLock, heartbeatJobLock, releaseJobLock, LOCK_KEYS } from "./jobLock";
import { isBackupManifest, type BackupManifest } from "./manifest";
import { RESTORE_REQUEST_ALERT_SKIP_REASONS, sendBackupAlert, sendRestoreRequestAlert, type Mailer } from "./notifications";
import { createSftpRemoteFs, mirrorRestoreLogOffsite, resolveOffsiteConfig, type OffsiteConfig, type RemoteFs } from "./offsite";
import { MANIFEST_FILENAME, artifactFileName, backupFilePath, isValidBackupId } from "./paths";
import {
  RESTORE_AUTHORIZATION_WINDOW_MINUTES,
  RESTORE_CODE_MAX_ATTEMPTS,
  RESTORE_CODE_MAX_SENDS,
  RESTORE_CODE_RESEND_COOLDOWN_SECONDS,
  RESTORE_CODE_TTL_MINUTES,
  RESTORE_OPERATION,
  RESTORE_REQUEST_TTL_MINUTES,
  computeSessionBinding,
  deriveRestoreCodeKey,
  generateCodeSalt,
  generateRestoreCode,
  hashRestoreCode,
  restoreCodeMatches,
} from "./restoreCode";
import { RECOVERABLE_BACKUP_STATUSES, RESTORE_ACTIVE_STATUSES, RESTORE_EXECUTING_STATUSES, toRestoreRequestDTO, type RestoreRequestDTO } from "./restoreDto";
import { restoreApplication, type RestoreHooks } from "./restoreEngine";
import { appendRestoreLogEntry, readRestoreLogForRequest, restoreLogPath, type RestoreLogEntry, type RestoreLogEvent } from "./restoreLog";
import { sanitizeRestoreErrorMessage } from "./sanitizeError";
import { readAppliedMigrations } from "./schemaIntrospect";
import { isConsistentSnapshotChecks } from "./verify";

/**
 * Restore request state machine.
 *
 *   PENDING_CODE ─verify─▶ CODE_VERIFIED ─claim─▶ EXECUTION_CLAIMED ─▶ EMERGENCY_BACKUP_RUNNING
 *        │                      │                                           │
 *        ├─abort/5 bad codes─▶ ABORTED   ├─window lapses─▶ EXPIRED        ├─emergency not recoverable─▶ FAILED
 *        ├─TTL lapses───────▶ EXPIRED                                     ▼
 *        └─code delivery fails▶ FAILED            EMERGENCY_BACKUP_VERIFIED ─▶ RESTORING
 *                                                                              │ rolled back ─▶ FAILED (data unchanged)
 *                                                                              ▼ (commit marker set in-transaction)
 *                                                  POST_CHECKS ─all pass─▶ COMPLETED
 *                                                              └─any fail─▶ RESTORED_HEALTH_CHECK_FAILED
 *   executor lease lapses: before commit ─▶ FAILED; after commit ─▶ UNKNOWN_RECOVERY_REQUIRED
 *
 * Every transition is a single conditional UPDATE (WHERE current status AND
 * requester AND session binding AND not expired), so double clicks, two
 * SUPER_ADMINs, abort-vs-begin races and stale tabs can never move a request
 * twice. Only the requesting SUPER_ADMIN, in the session that created the
 * request, can send/verify codes, abort, or begin.
 */

export interface RestoreActor {
  id: string;
  email: string | null;
  sessionId: string;
  /** Request context for the audit trail (from the server action's request headers). */
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface RestoreFlowDeps {
  prisma: PrismaClient;
  env: Record<string, string | undefined>;
  now: () => Date;
  root: string;
  mailer: Mailer | null;
  backupDeps: BackupJobDeps;
  /** Opens a DIRECT_URL client for the restore transaction and health checks. */
  openRestoreClient: () => { client: PrismaClient; dispose: () => Promise<void> };
  healthFetch?: Parameters<typeof runPostRestoreHealthChecks>[0]["fetchImpl"];
  shippedMigrations?: string[] | null;
  restoreHooks?: RestoreHooks;
  remoteFsFactory?: (config: OffsiteConfig) => RemoteFs;
  /** Test injection: replaces the emergency backup. */
  emergencyBackupImpl?: (deps: BackupJobDeps, params: Parameters<typeof runBackupJob>[1]) => Promise<BackupJobResult>;
  heartbeatIntervalMs?: number;
}

export type FlowFailure =
  | "RESTORE_DISABLED"
  | "NOT_AUTHORIZED"
  | "EMAIL_NOT_DELIVERABLE"
  | "EMAIL_NOT_VERIFIED"
  | "SESSION_NOT_FRESH"
  | "BACKUP_NOT_FOUND"
  | "BACKUP_NOT_RECOVERABLE"
  | "ACTIVE_REQUEST_EXISTS"
  | "RATE_LIMITED"
  | "REQUEST_NOT_FOUND"
  | "WRONG_STATE"
  | "EXPIRED"
  | "RESEND_TOO_SOON"
  | "TOO_MANY_SENDS"
  | "EMAIL_SEND_FAILED"
  | "NOT_REQUESTED"
  | "TOO_MANY_ATTEMPTS"
  | "INVALID_CODE"
  | "RESTORE_IN_PROGRESS";

export type FlowResult<T = object> = ({ ok: true } & T) | { ok: false; reason: FlowFailure; message: string };

const LEASE_SECONDS = 120;
const RESTORE_LOCK_LEASE_SECONDS = 180;
const ts = (d: Date) => d.toISOString();
const minutes = (n: number) => n * 60 * 1000;

function fail(reason: FlowFailure, message: string): { ok: false; reason: FlowFailure; message: string } {
  return { ok: false, reason, message };
}

function log(deps: RestoreFlowDeps, entry: Omit<RestoreLogEntry, "timestamp"> & { timestamp?: string }): void {
  appendRestoreLogEntry({ ...entry, timestamp: entry.timestamp ?? ts(deps.now()) }, deps.root);
}

function bindingFor(deps: RestoreFlowDeps, actor: RestoreActor): string {
  const secret = readBackupConfig(deps.env).sessionSecret;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not configured; restore authorization cannot be bound to a session.");
  return computeSessionBinding(actor.sessionId, secret);
}

function codeKeyFor(deps: RestoreFlowDeps): Buffer {
  const secret = readBackupConfig(deps.env).sessionSecret;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not configured; restore codes cannot be protected.");
  return deriveRestoreCodeKey(secret);
}

function isDeliverableEmail(email: string | null): email is string {
  return !!email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !email.endsWith("@phone.bitoron.bd");
}

/** Request context recorded in the external log / audit trail (never secrets). */
function actorContext(actor: RestoreActor): Record<string, string | null> {
  return { ipAddress: actor.ipAddress?.slice(0, 64) ?? null, userAgent: actor.userAgent?.slice(0, 300) ?? null };
}

/**
 * The address the code is sent to comes from the DATABASE, not the session:
 * the SUPER_ADMIN's own account email, which must be verified and deliverable.
 */
async function verifiedRestoreEmail(deps: RestoreFlowDeps, userId: string): Promise<{ ok: true; email: string } | { ok: false; reason: FlowFailure; message: string }> {
  const user = await deps.prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true, status: true } });
  if (!user || user.status !== "ACTIVE") return fail("NOT_AUTHORIZED", "Your account is not active.");
  if (!isDeliverableEmail(user.email)) return fail("EMAIL_NOT_DELIVERABLE", "Your account has no deliverable email address for the authorization code.");
  if (!user.emailVerified) return fail("EMAIL_NOT_VERIFIED", "Verify your account email address before requesting a restore.");
  return { ok: true, email: user.email };
}

/**
 * A restore may only be requested from a recent sign-in: the session must be
 * this SUPER_ADMIN's own, unexpired, and created within the configured window.
 * A long-lived or stolen session cookie alone cannot start a restore.
 */
async function requireFreshSession(deps: RestoreFlowDeps, actor: RestoreActor, now: Date, maxAgeMinutes: number): Promise<{ ok: true } | { ok: false; reason: FlowFailure; message: string }> {
  const session = await deps.prisma.session.findUnique({ where: { id: actor.sessionId }, select: { userId: true, createdAt: true, expiresAt: true } });
  const signInAgain = `Sign out and sign in again (restores require a sign-in within the last ${Math.round(maxAgeMinutes / 60 * 10) / 10} hours).`;
  if (!session || session.userId !== actor.id || session.expiresAt.getTime() <= now.getTime()) {
    return fail("SESSION_NOT_FRESH", `Your session could not be confirmed. ${signInAgain}`);
  }
  if (now.getTime() - session.createdAt.getTime() > minutes(maxAgeMinutes)) {
    return fail("SESSION_NOT_FRESH", `Your sign-in is too old to request a restore. ${signInAgain}`);
  }
  return { ok: true };
}

/**
 * Writes the RESTORE_AUTHORIZATION_TRAIL AuditLog record for a request that
 * reached a final state. It is written AFTER the outcome, so a committed
 * restore (which replaces AuditLog with the backup's copy) cannot erase it.
 * Built only from the RestoreRequest row and the external restore log — never
 * from codes, hashes, salts or session bindings. Best-effort and idempotent.
 */
export async function writeAuthorizationTrail(deps: Pick<RestoreFlowDeps, "prisma" | "root">, requestId: string, trigger: string): Promise<void> {
  try {
    const r = await deps.prisma.restoreRequest.findUnique({ where: { id: requestId } });
    if (!r) return;
    const existing = await deps.prisma.auditLog.findFirst({ where: { action: "RESTORE_AUTHORIZATION_TRAIL", entityType: "RestoreRequest", entityId: requestId }, select: { id: true } });
    if (existing) return;
    let entries: RestoreLogEntry[] = [];
    try {
      entries = readRestoreLogForRequest(requestId, deps.root);
    } catch {
      entries = [];
    }
    const ipOf = (e: RestoreLogEntry) => (typeof e.details?.ipAddress === "string" ? e.details.ipAddress : null);
    // Restore-request alert delivery counts survive the restore here (EmailLog rows do not). Copied field
    // by field from a whitelist so only non-identifying metadata is kept — never addresses or content.
    const alertDeliveryOf = (e: RestoreLogEntry) => {
      if (e.event !== "REQUEST_ALERT_SENT" && e.event !== "REQUEST_ALERT_FAILED") return {};
      const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
      const skipped = e.details?.skipped;
      return {
        recipientsNotified: count(e.details?.recipientsNotified),
        recipientsFailed: count(e.details?.recipientsFailed),
        skipped: typeof skipped === "string" && (RESTORE_REQUEST_ALERT_SKIP_REASONS as readonly string[]).includes(skipped) ? skipped : null,
      };
    };
    const ipAddresses = [...new Set(entries.map(ipOf).filter((ip): ip is string => !!ip))];
    const lastWithContext = [...entries].reverse().find((e) => ipOf(e));
    const backup = await deps.prisma.backupRecord.findUnique({ where: { id: r.backupId }, select: { timestampId: true } });
    const iso = (d: Date | null) => (d ? d.toISOString() : null);
    const details = {
      version: 1,
      trigger,
      requestId: r.id,
      finalStatus: r.status,
      failureStage: r.failureStage,
      failureReason: r.failureReason?.slice(0, 300) ?? null,
      operation: r.operation,
      backupRecordId: r.backupId,
      backupTimestampId: backup?.timestampId ?? null,
      requestedBy: r.requestedBy,
      requesterEmail: entries.find((e) => e.requestingSuperAdminEmail)?.requestingSuperAdminEmail ?? null,
      createdAt: iso(r.createdAt),
      codesSent: r.codeSendCount,
      codeAttempts: r.codeAttempts,
      codeVerifiedAt: iso(r.codeConsumedAt),
      claimedAt: iso(r.claimedAt),
      restoreCommittedAt: iso(r.restoreCommittedAt),
      completedAt: iso(r.completedAt),
      emergencyBackupId: r.emergencyBackupId,
      ipAddresses,
      events: entries.slice(-60).map((e) => ({ event: e.event, at: e.timestamp, ...(ipOf(e) ? { ip: ipOf(e) } : {}), ...alertDeliveryOf(e) })),
    };
    const data = {
      action: "RESTORE_AUTHORIZATION_TRAIL",
      entityType: "RestoreRequest",
      entityId: r.id,
      details,
      ipAddress: lastWithContext ? ipOf(lastWithContext) : null,
      userAgent: lastWithContext && typeof lastWithContext.details?.userAgent === "string" ? lastWithContext.details.userAgent : null,
    };
    try {
      await deps.prisma.auditLog.create({ data: { ...data, userId: r.requestedBy } });
    } catch {
      // The requester's user row may not exist after a restore to an older backup (FK) — keep the record anyway.
      await deps.prisma.auditLog.create({ data });
    }
  } catch (err) {
    try {
      appendRestoreLogEntry(
        { requestId, timestamp: new Date().toISOString(), event: "AUTHORIZATION_TRAIL_FAILED", requestingSuperAdminId: "system", failureReason: sanitizeRestoreErrorMessage(err).slice(0, 300) },
        deps.root,
      );
    } catch {
      // nothing more can be done; the external log still holds every event
    }
  }
}

export function readManifestForRecord(root: string, record: BackupRecord): BackupManifest | null {
  if (record.formatVersion == null || !isValidBackupId(record.timestampId)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(backupFilePath(root, record.timestampId, MANIFEST_FILENAME), "utf8"));
    return isBackupManifest(parsed) && parsed.backupId === record.timestampId ? parsed : null;
  } catch {
    return null;
  }
}

/** Per-backup reasons a restore cannot target this backup (credential-free). */
export function backupRestoreBlockers(params: {
  record: BackupRecord;
  manifest: BackupManifest | null;
  liveMigrations: string[] | null;
  now: Date;
  maxAgeDays: number;
}): string[] {
  const { record, manifest } = params;
  const blockers: string[] = [];
  if (record.formatVersion == null) return ["Legacy backup (JSON-only pipeline) — not recoverable."];
  if (!(RECOVERABLE_BACKUP_STATUSES as readonly string[]).includes(record.status)) blockers.push(`Backup is ${record.status}, not RECOVERABLE.`);
  if (record.localDeletedAt) blockers.push("Backup artifact was removed by retention.");
  if (!manifest) blockers.push("Backup manifest is missing or invalid.");
  if (params.now.getTime() - record.createdAt.getTime() > params.maxAgeDays * 86400000) {
    blockers.push(`Backup is older than the ${params.maxAgeDays}-day restore policy.`);
  }
  if (manifest && params.liveMigrations) {
    const same = JSON.stringify([...manifest.migrations.names].sort()) === JSON.stringify([...params.liveMigrations].sort());
    if (!same) blockers.push("Backup schema version (migrations) differs from the live database — restoring across migrations is not supported.");
  }
  return blockers;
}

export async function readLiveMigrations(prisma: PrismaClient): Promise<string[]> {
  return readAppliedMigrations(
    { query: (sql, ...p) => prisma.$queryRawUnsafe(sql, ...p), exec: (sql, ...p) => prisma.$executeRawUnsafe(sql, ...p) },
    "public",
  );
}

// ---------------------------------------------------------------------------
// Expiry / lease resolution
// ---------------------------------------------------------------------------

export async function expireStaleRestoreRequests(deps: Pick<RestoreFlowDeps, "prisma" | "now" | "root">): Promise<number> {
  const now = deps.now();
  let changed = 0;

  const stale = await deps.prisma.restoreRequest.findMany({
    where: {
      OR: [
        { status: "PENDING_CODE", expiresAt: { lt: now } },
        { status: "PENDING_CODE", expiresAt: null },
        { status: "CODE_VERIFIED", OR: [{ authorizedUntil: { lt: now } }, { authorizedUntil: null }] },
        { status: { in: [...RESTORE_EXECUTING_STATUSES] }, OR: [{ executionLeaseUntil: { lt: now } }, { executionLeaseUntil: null }] },
      ],
    },
  });

  for (const r of stale) {
    let data: Prisma.RestoreRequestUpdateManyMutationInput;
    let event: RestoreLogEvent;
    if (r.status === "PENDING_CODE" || r.status === "CODE_VERIFIED") {
      data = { status: "EXPIRED", codeHash: null, codeSalt: null, failureReason: "Request expired before it was used.", completedAt: now };
      event = "REQUEST_EXPIRED";
    } else if (r.status === "POST_CHECKS" || r.restoreCommittedAt) {
      data = {
        status: "UNKNOWN_RECOVERY_REQUIRED",
        failureStage: "POST_CHECKS",
        failureReason: "The restore COMMITTED but the executor stopped before health checks finished. Verify the application manually; the emergency backup is the rollback point.",
        completedAt: now,
      };
      event = "UNKNOWN_RECOVERY_REQUIRED";
    } else {
      data = {
        status: "FAILED",
        failureStage: r.status,
        failureReason: "The restore executor stopped before the restore committed. PostgreSQL rolled back any uncommitted work — application data is unchanged.",
        completedAt: now,
      };
      event = "EXECUTOR_LEASE_EXPIRED";
    }
    const where: Prisma.RestoreRequestWhereInput = { id: r.id, status: r.status };
    if (r.status === "RESTORING") where.restoreCommittedAt = null;
    const res = await deps.prisma.restoreRequest.updateMany({ where, data });
    if (res.count === 1) {
      changed++;
      try {
        appendRestoreLogEntry({ requestId: r.id, timestamp: ts(now), event, requestingSuperAdminId: r.requestedBy, failureReason: String(data.failureReason ?? "") }, deps.root);
      } catch {
        // log failures are surfaced by the executor paths; expiry must still proceed
      }
      await writeAuthorizationTrail(deps, r.id, event);
    }
  }
  return changed;
}

// ---------------------------------------------------------------------------
// Request / code / verify / abort
// ---------------------------------------------------------------------------

export async function createRestoreRequest(
  deps: RestoreFlowDeps,
  actor: RestoreActor,
  backupRecordId: string,
): Promise<FlowResult<{ request: RestoreRequestDTO }>> {
  const config = readBackupConfig(deps.env);
  const blockers = restoreConfigurationBlockers(config);
  if (blockers.length) return fail("RESTORE_DISABLED", blockers.join(" "));
  const binding = bindingFor(deps, actor);
  const now = deps.now();

  const emailCheck = await verifiedRestoreEmail(deps, actor.id);
  if (!emailCheck.ok) return emailCheck;
  const sessionCheck = await requireFreshSession(deps, actor, now, config.restoreSessionMaxAgeMinutes);
  if (!sessionCheck.ok) return sessionCheck;
  const requesterEmail = emailCheck.email;

  await expireStaleRestoreRequests(deps);

  const record = await deps.prisma.backupRecord.findUnique({ where: { id: backupRecordId } });
  if (!record) return fail("BACKUP_NOT_FOUND", "Backup not found.");
  const manifest = readManifestForRecord(deps.root, record);
  const liveMigrations = await readLiveMigrations(deps.prisma);
  const backupBlockers = backupRestoreBlockers({ record, manifest, liveMigrations, now, maxAgeDays: config.restoreMaxAgeDays });
  if (backupBlockers.length) return fail("BACKUP_NOT_RECOVERABLE", backupBlockers.join(" "));

  const recent = await deps.prisma.restoreRequest.count({ where: { requestedBy: actor.id, createdAt: { gte: new Date(now.getTime() - minutes(60)) } } });
  if (recent >= config.restoreRequestsPerHour) return fail("RATE_LIMITED", "Too many restore requests in the last hour.");

  let request: RestoreRequest;
  try {
    request = await deps.prisma.$transaction(
      async (tx) => {
        const active = await tx.restoreRequest.count({ where: { status: { in: [...RESTORE_ACTIVE_STATUSES] } } });
        if (active > 0) throw new ActiveRequestExists();
        return tx.restoreRequest.create({
          data: {
            backupId: record.id,
            requestedBy: actor.id,
            status: "PENDING_CODE",
            operation: RESTORE_OPERATION,
            sessionBinding: binding,
            expiresAt: new Date(now.getTime() + minutes(RESTORE_REQUEST_TTL_MINUTES)),
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (err) {
    if (err instanceof ActiveRequestExists || (err as { code?: string }).code === "P2034") {
      return fail("ACTIVE_REQUEST_EXISTS", "Another restore request is already active.");
    }
    throw err;
  }

  log(deps, {
    requestId: request.id,
    event: "REQUEST_CREATED",
    requestingSuperAdminId: actor.id,
    requestingSuperAdminEmail: requesterEmail,
    selectedBackupId: record.id,
    selectedBackupTimestampId: record.timestampId,
    selectedBackupSha256: record.sha256,
    details: actorContext(actor),
  });

  // Out-of-band, code-free alert to the owner/other SUPER_ADMINs. Best-effort: a failed alert is
  // recorded but does not block a (possibly urgent) disaster recovery.
  const alert = await sendRestoreRequestAlert(
    { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now: deps.now },
    { requestId: request.id, requesterEmail, backupTimestampId: record.timestampId, ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null },
  );
  log(deps, {
    requestId: request.id,
    event: alert.sent > 0 && alert.failed === 0 ? "REQUEST_ALERT_SENT" : "REQUEST_ALERT_FAILED",
    requestingSuperAdminId: actor.id,
    details: { recipientsNotified: alert.sent, recipientsFailed: alert.failed, skipped: alert.skipped ?? null },
  });
  return { ok: true, request: toRestoreRequestDTO(request) };
}

class ActiveRequestExists extends Error {}

export async function sendRestoreCode(
  deps: RestoreFlowDeps,
  actor: RestoreActor,
  requestId: string,
): Promise<FlowResult<{ request: RestoreRequestDTO }>> {
  const binding = bindingFor(deps, actor);
  const now = deps.now();
  const emailCheck = await verifiedRestoreEmail(deps, actor.id);
  if (!emailCheck.ok) return emailCheck;
  const recipient = emailCheck.email;

  const current = await deps.prisma.restoreRequest.findUnique({ where: { id: requestId } });
  if (!current) return fail("REQUEST_NOT_FOUND", "Restore request not found.");
  if (current.requestedBy !== actor.id || current.sessionBinding !== binding) return fail("NOT_AUTHORIZED", "Only the requesting SUPER_ADMIN, in the same session, can do this.");
  if (current.status !== "PENDING_CODE") return fail("WRONG_STATE", `Request is ${current.status}.`);
  if (!current.expiresAt || current.expiresAt <= now) {
    await expireStaleRestoreRequests(deps);
    return fail("EXPIRED", "Restore request expired.");
  }
  if (current.codeSendCount >= RESTORE_CODE_MAX_SENDS) return fail("TOO_MANY_SENDS", "Maximum number of codes already sent for this request.");
  if (current.lastCodeSentAt && now.getTime() - current.lastCodeSentAt.getTime() < RESTORE_CODE_RESEND_COOLDOWN_SECONDS * 1000) {
    return fail("RESEND_TOO_SOON", `Wait ${RESTORE_CODE_RESEND_COOLDOWN_SECONDS} seconds between codes.`);
  }

  const code = generateRestoreCode();
  const salt = generateCodeSalt();
  const codeHash = hashRestoreCode(
    code,
    salt,
    { requestId: current.id, backupId: current.backupId, requestedBy: actor.id, sessionBinding: binding, operation: current.operation },
    codeKeyFor(deps),
  );
  const codeExpiresAt = new Date(Math.min(now.getTime() + minutes(RESTORE_CODE_TTL_MINUTES), current.expiresAt.getTime()));

  const updated = await deps.prisma.restoreRequest.updateMany({
    where: {
      id: current.id,
      requestedBy: actor.id,
      sessionBinding: binding,
      backupId: current.backupId,
      status: "PENDING_CODE",
      codeConsumedAt: null,
      codeSendCount: current.codeSendCount,
      expiresAt: { gt: now },
    },
    data: { codeHash, codeSalt: salt, codeExpiresAt, codeSendCount: { increment: 1 }, lastCodeSentAt: now },
  });
  if (updated.count !== 1) return fail("WRONG_STATE", "The request changed concurrently; try again.");

  const record = await deps.prisma.backupRecord.findUnique({ where: { id: current.backupId } });
  const mail = deps.mailer
    ? await deps.mailer({
        to: recipient,
        subject: "Bitoron.bd — Database Restore Authorization Code",
        template: "restore-authorization-code",
        relatedType: "RestoreRequest",
        relatedId: current.id,
        html:
          `<p>A restore of the Bitoron.bd application database was requested from your SUPER_ADMIN session.</p>` +
          `<p>Backup: <code>${record?.timestampId ?? current.backupId}</code></p>` +
          `<p>Authorization code (expires in ${RESTORE_CODE_TTL_MINUTES} minutes, single use, valid only in the session that requested it):</p>` +
          `<p style="font-size:28px;font-weight:700;letter-spacing:4px;">${code}</p>` +
          `<p>If you did not request this, do not use the code and review admin access immediately.</p>`,
        text:
          `A restore of the Bitoron.bd application database was requested from your SUPER_ADMIN session. Backup: ${record?.timestampId ?? current.backupId}. ` +
          `Authorization code (expires in ${RESTORE_CODE_TTL_MINUTES} minutes, single use, valid only in the requesting session): ${code}. ` +
          "If you did not request this, do not use the code and review admin access immediately.",
      })
    : { success: false, error: "No mailer configured." };

  if (!mail.success) {
    // Never leave a blocking request behind a code nobody received.
    await deps.prisma.restoreRequest.updateMany({
      where: { id: current.id, status: "PENDING_CODE" },
      data: { status: "FAILED", failureStage: "CODE_DELIVERY", failureReason: "The authorization code email could not be delivered.", codeHash: null, codeSalt: null, completedAt: deps.now() },
    });
    log(deps, { requestId: current.id, event: "CODE_SEND_FAILED", requestingSuperAdminId: actor.id, details: { sendCount: current.codeSendCount + 1, ...actorContext(actor) } });
    await writeAuthorizationTrail(deps, current.id, "CODE_DELIVERY_FAILED");
    return fail("EMAIL_SEND_FAILED", "The authorization code could not be emailed. The request was closed; you can start a new one.");
  }
  log(deps, { requestId: current.id, event: "CODE_SENT", requestingSuperAdminId: actor.id, requestingSuperAdminEmail: recipient, details: { sendCount: current.codeSendCount + 1, ...actorContext(actor) } });
  const fresh = await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: current.id } });
  return { ok: true, request: toRestoreRequestDTO(fresh) };
}

export async function verifyRestoreCodeForRequest(
  deps: RestoreFlowDeps,
  actor: RestoreActor,
  requestId: string,
  submittedCode: string,
): Promise<FlowResult<{ request: RestoreRequestDTO }>> {
  const binding = bindingFor(deps, actor);
  const now = deps.now();

  // 1. Atomically consume one attempt BEFORE comparing (concurrency-safe attempt limit).
  const consumed = await deps.prisma.$queryRawUnsafe<Array<{ attempts: number; codeHash: string; codeSalt: string; backupId: string; operation: string }>>(
    `UPDATE "RestoreRequest"
        SET "codeAttempts" = "codeAttempts" + 1, "updatedAt" = now()
      WHERE "id" = $1 AND "requestedBy" = $2 AND "sessionBinding" = $3
        AND "status" = 'PENDING_CODE' AND "codeConsumedAt" IS NULL AND "codeHash" IS NOT NULL
        AND "codeExpiresAt" > $4::timestamp AND "expiresAt" > $4::timestamp AND "codeAttempts" < $5
      RETURNING "codeAttempts" AS attempts, "codeHash" AS "codeHash", "codeSalt" AS "codeSalt", "backupId" AS "backupId", "operation" AS operation`,
    requestId,
    actor.id,
    binding,
    ts(now),
    RESTORE_CODE_MAX_ATTEMPTS,
  );

  if (consumed.length !== 1) {
    const r = await deps.prisma.restoreRequest.findUnique({ where: { id: requestId } });
    if (!r) return fail("REQUEST_NOT_FOUND", "Restore request not found.");
    if (r.requestedBy !== actor.id || r.sessionBinding !== binding) return fail("NOT_AUTHORIZED", "Only the requesting SUPER_ADMIN, in the same session, can verify this code.");
    if (r.status !== "PENDING_CODE") return fail("WRONG_STATE", `Request is ${r.status}.`);
    if (!r.codeHash) return fail("NOT_REQUESTED", "No code has been sent for this request.");
    if (r.codeAttempts >= RESTORE_CODE_MAX_ATTEMPTS) return fail("TOO_MANY_ATTEMPTS", "Too many attempts.");
    await expireStaleRestoreRequests(deps);
    return fail("EXPIRED", "The code or request expired.");
  }

  const row = consumed[0];
  const matches = restoreCodeMatches(
    submittedCode,
    row.codeSalt,
    row.codeHash,
    { requestId, backupId: row.backupId, requestedBy: actor.id, sessionBinding: binding, operation: row.operation },
    codeKeyFor(deps),
  );

  if (matches) {
    const verified = await deps.prisma.restoreRequest.updateMany({
      where: { id: requestId, requestedBy: actor.id, sessionBinding: binding, status: "PENDING_CODE", codeConsumedAt: null, codeHash: row.codeHash },
      data: {
        status: "CODE_VERIFIED",
        codeConsumedAt: now,
        codeHash: null,
        codeSalt: null,
        authorizedUntil: new Date(now.getTime() + minutes(RESTORE_AUTHORIZATION_WINDOW_MINUTES)),
      },
    });
    if (verified.count !== 1) return fail("WRONG_STATE", "The request changed concurrently.");
    log(deps, { requestId, event: "CODE_VERIFIED", requestingSuperAdminId: actor.id, details: { attempts: Number(row.attempts), ...actorContext(actor) } });
    return { ok: true, request: toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } })) };
  }

  const exhausted = Number(row.attempts) >= RESTORE_CODE_MAX_ATTEMPTS;
  if (exhausted) {
    await deps.prisma.restoreRequest.updateMany({
      where: { id: requestId, status: "PENDING_CODE" },
      data: { status: "ABORTED", failureReason: "Too many failed authorization code attempts.", codeHash: null, codeSalt: null, completedAt: now },
    });
  }
  log(deps, {
    requestId,
    event: exhausted ? "CODE_ABORTED_TOO_MANY_ATTEMPTS" : "CODE_FAILED",
    requestingSuperAdminId: actor.id,
    details: { attempts: Number(row.attempts), ...actorContext(actor) },
  });
  if (exhausted) await writeAuthorizationTrail(deps, requestId, "TOO_MANY_ATTEMPTS");
  return exhausted ? fail("TOO_MANY_ATTEMPTS", "Too many failed attempts — the request was cancelled.") : fail("INVALID_CODE", "Incorrect code.");
}

export async function abortRestoreRequest(deps: RestoreFlowDeps, actor: RestoreActor, requestId: string): Promise<FlowResult> {
  const binding = bindingFor(deps, actor);
  const res = await deps.prisma.restoreRequest.updateMany({
    where: { id: requestId, requestedBy: actor.id, sessionBinding: binding, status: { in: ["PENDING_CODE", "CODE_VERIFIED"] } },
    data: { status: "ABORTED", failureReason: "Cancelled by the requesting SUPER_ADMIN.", codeHash: null, codeSalt: null, completedAt: deps.now() },
  });
  if (res.count !== 1) {
    const r = await deps.prisma.restoreRequest.findUnique({ where: { id: requestId } });
    if (!r) return fail("REQUEST_NOT_FOUND", "Restore request not found.");
    if (r.requestedBy !== actor.id || r.sessionBinding !== binding) return fail("NOT_AUTHORIZED", "Only the requesting SUPER_ADMIN, in the same session, can cancel this request.");
    return fail("WRONG_STATE", `Request is ${r.status} and can no longer be cancelled.`);
  }
  log(deps, { requestId, event: "REQUEST_ABORTED", requestingSuperAdminId: actor.id, details: actorContext(actor) });
  await writeAuthorizationTrail(deps, requestId, "ABORTED_BY_REQUESTER");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Claim + execute
// ---------------------------------------------------------------------------

export async function claimRestoreExecution(
  deps: RestoreFlowDeps,
  actor: RestoreActor,
  requestId: string,
): Promise<FlowResult<{ request: RestoreRequestDTO }>> {
  const config = readBackupConfig(deps.env);
  const blockers = restoreConfigurationBlockers(config);
  if (blockers.length) return fail("RESTORE_DISABLED", blockers.join(" "));
  const binding = bindingFor(deps, actor);
  const now = deps.now();

  const claimed = await deps.prisma.restoreRequest.updateMany({
    where: { id: requestId, requestedBy: actor.id, sessionBinding: binding, status: "CODE_VERIFIED", authorizedUntil: { gt: now } },
    data: { status: "EXECUTION_CLAIMED", claimedAt: now, startedAt: now, heartbeatAt: now, executionLeaseUntil: new Date(now.getTime() + LEASE_SECONDS * 1000) },
  });
  if (claimed.count !== 1) {
    const r = await deps.prisma.restoreRequest.findUnique({ where: { id: requestId } });
    if (!r) return fail("REQUEST_NOT_FOUND", "Restore request not found.");
    if (r.requestedBy !== actor.id || r.sessionBinding !== binding) return fail("NOT_AUTHORIZED", "Only the requesting SUPER_ADMIN, in the same session, can begin this restore.");
    if (r.status === "CODE_VERIFIED") {
      await expireStaleRestoreRequests(deps);
      return fail("EXPIRED", "The authorization window expired. Start a new request.");
    }
    return fail("WRONG_STATE", `Request is ${r.status} — it cannot be started (again).`);
  }

  const gotLock = await acquireJobLock(deps.prisma, LOCK_KEYS.restore, requestId, RESTORE_LOCK_LEASE_SECONDS);
  if (!gotLock) {
    await deps.prisma.restoreRequest.updateMany({
      where: { id: requestId, status: "EXECUTION_CLAIMED" },
      data: { status: "FAILED", failureStage: "CLAIM", failureReason: "Another restore or trial restore holds the restore lock.", completedAt: deps.now() },
    });
    await writeAuthorizationTrail(deps, requestId, "CLAIM_FAILED");
    return fail("RESTORE_IN_PROGRESS", "Another restore or trial restore is already running.");
  }
  log(deps, { requestId, event: "EXECUTION_CLAIMED", requestingSuperAdminId: actor.id, details: actorContext(actor) });
  return { ok: true, request: toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } })) };
}

async function transition(
  deps: RestoreFlowDeps,
  requestId: string,
  from: RestoreRequest["status"],
  data: Prisma.RestoreRequestUpdateManyMutationInput,
): Promise<boolean> {
  const res = await deps.prisma.restoreRequest.updateMany({ where: { id: requestId, status: from }, data });
  return res.count === 1;
}

async function failRequest(
  deps: RestoreFlowDeps,
  request: RestoreRequest,
  from: RestoreRequest["status"],
  stage: string,
  reason: string,
  event: RestoreLogEvent,
): Promise<void> {
  await transition(deps, request.id, from, { status: "FAILED", failureStage: stage, failureReason: reason.slice(0, 1000), completedAt: deps.now() });
  log(deps, { requestId: request.id, event, requestingSuperAdminId: request.requestedBy, failureReason: reason.slice(0, 1000) });
  await writeAuthorizationTrail(deps, request.id, `FAILED_${stage}`);
  await sendBackupAlert(
    { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now: deps.now },
    { kind: "RESTORE_FAILED", subject: `Restore did not run (${stage})`, lines: [`Request ${request.id}`, reason.slice(0, 500), "Application data was NOT changed."], relatedId: request.id },
  );
}

/**
 * Runs an EXECUTION_CLAIMED request to completion. Safe to call only once per
 * request: every stage transition is conditional on the previous stage.
 */
export async function executeRestoreRequest(deps: RestoreFlowDeps, requestId: string): Promise<RestoreRequestDTO | null> {
  const initial = await deps.prisma.restoreRequest.findUnique({ where: { id: requestId } });
  if (!initial || initial.status !== "EXECUTION_CLAIMED") return initial ? toRestoreRequestDTO(initial) : null;
  const request = initial;
  const actorId = request.requestedBy;

  let leaseLost = false;
  const heartbeat = setInterval(() => {
    const now = deps.now();
    deps.prisma.restoreRequest
      .updateMany({
        where: { id: requestId, status: { in: [...RESTORE_EXECUTING_STATUSES] } },
        data: { heartbeatAt: now, executionLeaseUntil: new Date(now.getTime() + LEASE_SECONDS * 1000) },
      })
      .then(() => heartbeatJobLock(deps.prisma, LOCK_KEYS.restore, requestId, RESTORE_LOCK_LEASE_SECONDS))
      .then((ok) => {
        if (!ok) leaseLost = true;
      })
      .catch(() => (leaseLost = true));
  }, deps.heartbeatIntervalMs ?? 20000);
  heartbeat.unref?.();

  try {
    // ---- Preconditions, re-checked at execution time ----
    const config = readBackupConfig(deps.env);
    const blockers = restoreConfigurationBlockers(config);
    const record = await deps.prisma.backupRecord.findUnique({ where: { id: request.backupId } });
    const manifest = record ? readManifestForRecord(deps.root, record) : null;
    const liveMigrations = await readLiveMigrations(deps.prisma);
    if (record) blockers.push(...backupRestoreBlockers({ record, manifest, liveMigrations, now: deps.now(), maxAgeDays: config.restoreMaxAgeDays }));
    else blockers.push("Target backup record not found.");
    if (blockers.length === 0 && record) {
      const v = await verifyBackupRecordJob(deps.backupDeps, record.id);
      if (!v.ok) blockers.push(`Target backup failed integrity verification at execution time: ${v.error ?? "unknown"}`);
    }
    if (blockers.length > 0 || !record || !manifest) {
      await failRequest(deps, request, "EXECUTION_CLAIMED", "PRECONDITION", blockers.join(" "), "PRECONDITION_FAILED");
      return toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } }));
    }

    // ---- Emergency backup (must be RECOVERABLE) ----
    if (!(await transition(deps, requestId, "EXECUTION_CLAIMED", { status: "EMERGENCY_BACKUP_RUNNING" }))) {
      return toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } }));
    }
    log(deps, { requestId, event: "EMERGENCY_BACKUP_STARTED", requestingSuperAdminId: actorId, selectedBackupId: record.id, selectedBackupTimestampId: record.timestampId });
    let emergency: BackupJobResult;
    try {
      emergency = await (deps.emergencyBackupImpl ?? runBackupJob)(deps.backupDeps, { type: "PRE_RESTORE", createdBy: actorId, runRetention: false });
    } catch (err) {
      emergency = { ok: false, busy: false, backupId: null, recordId: null, status: null, recoverable: false, snapshotConsistent: false, offsiteStatus: null, failureStage: "EMERGENCY", error: sanitizeRestoreErrorMessage(err) };
    }
    const emergencyRecord = emergency.recordId ? await deps.prisma.backupRecord.findUnique({ where: { id: emergency.recordId } }) : null;
    // Hard gate: the emergency backup must be a v1 SQL artifact that passed integrity AND full structural
    // consistency verification — i.e. a faithful, restorable snapshot of the pre-restore database.
    // Normally it is fully RECOVERABLE. When the live database is already damaged (e.g. a dropped table),
    // the only check allowed to fail is application completeness — that damage is what the restore repairs.
    const fullyRecoverable =
      emergency.ok && emergency.recoverable && (RECOVERABLE_BACKUP_STATUSES as readonly string[]).includes(emergencyRecord?.status ?? "");
    const consistentSnapshotOfDamagedDb =
      !emergency.ok && emergency.snapshotConsistent && emergencyRecord?.status === "VERIFIED" && isConsistentSnapshotChecks(emergencyRecord.verificationDetails);
    const emergencyRecoverable = !!emergencyRecord && emergencyRecord.formatVersion != null && !emergencyRecord.localDeletedAt && (fullyRecoverable || consistentSnapshotOfDamagedDb);
    if (!emergencyRecoverable) {
      await failRequest(
        deps,
        request,
        "EMERGENCY_BACKUP_RUNNING",
        "EMERGENCY_BACKUP",
        `Emergency backup is not a verified recoverable SQL backup (${emergency.busy ? "another backup was running" : emergency.error ?? emergencyRecord?.status ?? "unknown"}). Restore was NOT attempted.`,
        emergency.ok ? "EMERGENCY_BACKUP_VERIFICATION_FAILED" : "EMERGENCY_BACKUP_FAILED",
      );
      return toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } }));
    }
    if (!(await transition(deps, requestId, "EMERGENCY_BACKUP_RUNNING", { status: "EMERGENCY_BACKUP_VERIFIED", emergencyBackupId: emergencyRecord!.id }))) {
      return toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } }));
    }
    log(deps, {
      requestId,
      event: "EMERGENCY_BACKUP_COMPLETED",
      requestingSuperAdminId: actorId,
      emergencyBackupId: emergencyRecord!.id,
      emergencyBackupTimestampId: emergencyRecord!.timestampId,
      details: { emergencySnapshot: fullyRecoverable ? "RECOVERABLE" : "CONSISTENT_SNAPSHOT_OF_INCOMPLETE_SCHEMA" },
    });

    if (leaseLost) {
      await failRequest(deps, request, "EMERGENCY_BACKUP_VERIFIED", "LEASE", "Executor lease was lost before the restore started.", "RESTORE_FAILED");
      return toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } }));
    }

    // ---- Restore (single transaction) ----
    if (!(await transition(deps, requestId, "EMERGENCY_BACKUP_VERIFIED", { status: "RESTORING" }))) {
      return toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } }));
    }
    log(deps, {
      requestId,
      event: "RESTORE_STARTED",
      requestingSuperAdminId: actorId,
      selectedBackupId: record.id,
      selectedBackupTimestampId: record.timestampId,
      selectedBackupSha256: record.sha256,
      emergencyBackupId: emergencyRecord!.id,
      emergencyBackupTimestampId: emergencyRecord!.timestampId,
    });

    const opened = deps.openRestoreClient();
    let restoreError: unknown = null;
    try {
      const result = await restoreApplication({
        client: opened.client,
        artifactPath: backupFilePath(deps.root, record.timestampId, artifactFileName(record.timestampId)),
        manifest,
        requestId,
        hooks: deps.restoreHooks,
      });
      log(deps, {
        requestId,
        event: "RESTORE_COMMITTED",
        requestingSuperAdminId: actorId,
        details: { restoredTables: result.restoredTables, droppedTables: result.droppedTables, dataRows: result.dataRows, durationMs: result.durationMs },
      });
    } catch (err) {
      restoreError = err;
    } finally {
      await opened.dispose();
    }

    const afterRestore = await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } });
    if (restoreError && !afterRestore.restoreCommittedAt) {
      const reason = `Restore transaction rolled back — application data unchanged. Cause: ${sanitizeRestoreErrorMessage(restoreError).slice(0, 600)}`;
      await transition(deps, requestId, "RESTORING", { status: "FAILED", failureStage: "RESTORE", failureReason: reason, completedAt: deps.now() });
      log(deps, { requestId, event: "RESTORE_ROLLED_BACK", requestingSuperAdminId: actorId, failureReason: reason });
      await writeAuthorizationTrail(deps, requestId, "RESTORE_ROLLED_BACK");
      await sendBackupAlert(
        { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now: deps.now },
        { kind: "RESTORE_FAILED", subject: "Restore failed and was rolled back", lines: [`Request ${requestId}`, reason], relatedId: requestId },
      );
      return toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } }));
    }

    // ---- Post-restore health checks (commit marker set ⇒ status POST_CHECKS) ----
    const checkClient = deps.openRestoreClient();
    let checks: HealthCheckResult[];
    try {
      checks = await runPostRestoreHealthChecks({
        client: checkClient.client,
        manifest,
        baseUrl: config.healthBaseUrl!,
        shippedMigrations: deps.shippedMigrations ?? null,
        fetchImpl: deps.healthFetch,
      });
    } catch (err) {
      checks = [{ check: "health check execution", status: "FAIL", details: sanitizeRestoreErrorMessage(err).slice(0, 300) }];
    } finally {
      await checkClient.dispose();
    }
    const allPassed = checks.length > 0 && checks.every((c) => c.status === "PASS");
    log(deps, { requestId, event: "HEALTH_CHECK_RESULT", requestingSuperAdminId: actorId, healthCheckResult: { allPassed, results: checks } });

    const finalStatus = allPassed ? "COMPLETED" : "RESTORED_HEALTH_CHECK_FAILED";
    await transition(deps, requestId, "POST_CHECKS", {
      status: finalStatus,
      healthChecks: JSON.parse(JSON.stringify(checks)),
      completedAt: deps.now(),
      failureStage: allPassed ? null : "POST_CHECKS",
      failureReason: allPassed ? null : "The restore committed but one or more health checks failed. The emergency backup is the rollback point.",
    });
    log(deps, { requestId, event: allPassed ? "RESTORE_COMPLETED" : "RESTORE_FAILED", requestingSuperAdminId: actorId, healthCheckResult: { allPassed } });
    try {
      await deps.prisma.auditLog.create({
        data: {
          userId: actorId,
          action: allPassed ? "RESTORE_COMPLETED" : "RESTORE_HEALTH_CHECK_FAILED",
          entityType: "RestoreRequest",
          entityId: requestId,
          details: { backupId: record.timestampId, emergencyBackupId: emergencyRecord!.timestampId },
        },
      });
    } catch {
      // AuditLog is a convenience mirror; the file log above is canonical.
    }
    // Written after the commit, so it lands in the RESTORED AuditLog and survives the restore it records.
    await writeAuthorizationTrail(deps, requestId, finalStatus);
    await sendBackupAlert(
      { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now: deps.now },
      {
        kind: allPassed ? "RESTORE_COMPLETED" : "RESTORE_HEALTH_CHECK_FAILED",
        subject: allPassed ? "Database restore completed" : "Database restore committed but health checks FAILED",
        lines: [`Request ${requestId}`, `Restored backup ${record.timestampId}`, `Emergency backup ${emergencyRecord!.timestampId}`, ...checks.filter((c) => c.status === "FAIL").map((c) => `${c.check}: ${c.details}`)],
        relatedId: requestId,
      },
    );
    return toRestoreRequestDTO(await deps.prisma.restoreRequest.findUniqueOrThrow({ where: { id: requestId } }));
  } catch (err) {
    const fresh = await deps.prisma.restoreRequest.findUnique({ where: { id: requestId } }).catch(() => null);
    const reason = sanitizeRestoreErrorMessage(err).slice(0, 800);
    if (fresh && (RESTORE_EXECUTING_STATUSES as readonly string[]).includes(fresh.status)) {
      const committed = Boolean(fresh.restoreCommittedAt);
      await deps.prisma.restoreRequest.updateMany({
        where: { id: requestId, status: fresh.status },
        data: committed
          ? { status: "UNKNOWN_RECOVERY_REQUIRED", failureStage: fresh.status, failureReason: `Restore committed; post-restore stage errored: ${reason}`, completedAt: deps.now() }
          : { status: "FAILED", failureStage: fresh.status, failureReason: `Restore did not commit (data unchanged): ${reason}`, completedAt: deps.now() },
      });
      try {
        log(deps, { requestId, event: committed ? "UNKNOWN_RECOVERY_REQUIRED" : "RESTORE_FAILED", requestingSuperAdminId: actorId, failureReason: reason });
      } catch {
        // nothing more can be done
      }
      await writeAuthorizationTrail(deps, requestId, committed ? "UNKNOWN_RECOVERY_REQUIRED" : "RESTORE_FAILED");
      await sendBackupAlert(
        { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now: deps.now },
        { kind: committed ? "RESTORE_UNKNOWN" : "RESTORE_FAILED", subject: committed ? "Restore outcome needs manual review" : "Restore failed before commit", lines: [`Request ${requestId}`, reason], relatedId: requestId },
      );
    }
    return fresh ? toRestoreRequestDTO(fresh) : null;
  } finally {
    clearInterval(heartbeat);
    await releaseJobLock(deps.prisma, LOCK_KEYS.restore, requestId).catch(() => undefined);
    const offsite = resolveOffsiteConfig(deps.env);
    if (offsite.state === "CONFIGURED" && offsite.config) {
      const mirrored = await mirrorRestoreLogOffsite({
        remote: (deps.remoteFsFactory ?? createSftpRemoteFs)(offsite.config),
        config: offsite.config,
        localLogPath: restoreLogPath(deps.root),
      }).catch((e) => ({ ok: false, error: sanitizeRestoreErrorMessage(e) }));
      if (!mirrored.ok) {
        try {
          log(deps, { requestId, event: "LOG_MIRROR_FAILED", requestingSuperAdminId: actorId, failureReason: mirrored.error ?? "unknown" });
        } catch {
          // ignore
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Read models
// ---------------------------------------------------------------------------

export async function getRestoreRequestForActor(
  deps: Pick<RestoreFlowDeps, "prisma" | "root">,
  actor: Pick<RestoreActor, "id">,
  requestId: string,
): Promise<FlowResult<{ request: RestoreRequestDTO; log: RestoreLogEntry[] }>> {
  const r = await deps.prisma.restoreRequest.findUnique({ where: { id: requestId } });
  if (!r) return fail("REQUEST_NOT_FOUND", "Restore request not found.");
  if (r.requestedBy !== actor.id) return fail("NOT_AUTHORIZED", "This restore request belongs to another SUPER_ADMIN.");
  return { ok: true, request: toRestoreRequestDTO(r), log: readRestoreLogForRequest(requestId, deps.root) };
}

export async function getActiveRestoreOverview(
  deps: Pick<RestoreFlowDeps, "prisma" | "now" | "root">,
  actor: Pick<RestoreActor, "id">,
): Promise<{ mine: RestoreRequestDTO | null; other: { status: RestoreRequest["status"]; createdAt: string } | null }> {
  await expireStaleRestoreRequests(deps);
  const active = await deps.prisma.restoreRequest.findFirst({
    where: { status: { in: [...RESTORE_ACTIVE_STATUSES] } },
    orderBy: { createdAt: "desc" },
  });
  if (!active) {
    const recentMine = await deps.prisma.restoreRequest.findFirst({
      where: {
        requestedBy: actor.id,
        status: { in: ["COMPLETED", "FAILED", "RESTORED_HEALTH_CHECK_FAILED", "UNKNOWN_RECOVERY_REQUIRED"] },
        updatedAt: { gte: new Date(deps.now().getTime() - 24 * 3600 * 1000) },
        startedAt: { not: null },
      },
      orderBy: { updatedAt: "desc" },
    });
    return { mine: recentMine ? toRestoreRequestDTO(recentMine) : null, other: null };
  }
  if (active.requestedBy === actor.id) return { mine: toRestoreRequestDTO(active), other: null };
  return { mine: null, other: { status: active.status, createdAt: active.createdAt.toISOString() } };
}

/** Starts the executor in the background of the current Node process. */
export function startRestoreExecutor(deps: RestoreFlowDeps, requestId: string): void {
  void executeRestoreRequest(deps, requestId).catch((err) => {
    console.error("[restore] Executor crashed:", sanitizeRestoreErrorMessage(err));
  });
}
