import type { PrismaClient } from "@prisma/client";

/**
 * Backup/restore alerting through the application's existing email service
 * (no third-party services). Recipients: BACKUP_ALERT_EMAILS (comma-separated)
 * or, when unset, every ACTIVE SUPER_ADMIN with a deliverable email address.
 *
 * Alerts are de-duplicated per key through a SystemSetting row so a failing
 * daily job or a stale-backup condition does not email on every request.
 * Alert content never includes credentials, URLs with credentials, codes,
 * or hashes.
 */

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  template: string;
  relatedType?: string;
  relatedId?: string;
}

export type Mailer = (message: MailMessage) => Promise<{ success: boolean; error?: string }>;

export type BackupAlertKind =
  | "BACKUP_FAILED"
  | "BACKUP_NOT_RECOVERABLE"
  | "OFFSITE_FAILED"
  | "BACKUP_STALE"
  | "RESTORE_FAILED"
  | "RESTORE_HEALTH_CHECK_FAILED"
  | "RESTORE_UNKNOWN"
  | "RESTORE_COMPLETED";

const ALERT_STATE_KEY = "backup_alert_state";
const PHONE_EMAIL_DOMAIN = "@phone.bitoron.bd";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function resolveAlertRecipients(prisma: PrismaClient, env: Record<string, string | undefined>): Promise<string[]> {
  const configured = (env.BACKUP_ALERT_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (configured.length > 0) return Array.from(new Set(configured));
  // Suspended/inactive SUPER_ADMINs no longer receive backup or restore alerts.
  const admins = await prisma.userRole.findMany({
    where: { role: { name: "SUPER_ADMIN" }, user: { status: "ACTIVE" } },
    select: { user: { select: { email: true } } },
  });
  return Array.from(
    new Set(
      admins
        .map((a) => a.user.email)
        .filter((e): e is string => typeof e === "string" && e.includes("@") && !e.endsWith(PHONE_EMAIL_DOMAIN)),
    ),
  );
}

/**
 * Recipients of the "restore requested" alert: the configured owner/alert
 * addresses AND every other active SUPER_ADMIN, never the requester. The point
 * is an out-of-band signal that reaches someone other than the person (or
 * hijacked account) asking for the restore.
 */
export async function resolveRestoreRequestAlertRecipients(
  prisma: PrismaClient,
  env: Record<string, string | undefined>,
  requesterEmail: string | null,
): Promise<string[]> {
  const configured = (env.BACKUP_ALERT_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  const admins = await prisma.userRole.findMany({
    where: { role: { name: "SUPER_ADMIN" }, user: { status: "ACTIVE" } },
    select: { user: { select: { email: true } } },
  });
  const adminEmails = admins
    .map((a) => a.user.email)
    .filter((e): e is string => typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !e.endsWith(PHONE_EMAIL_DOMAIN));
  const requester = requesterEmail?.trim().toLowerCase() ?? "";
  const byAddress = new Map<string, string>();
  for (const e of [...configured, ...adminEmails]) {
    const k = e.toLowerCase();
    if (k !== requester && !byAddress.has(k)) byAddress.set(k, e);
  }
  return [...byAddress.values()];
}

/** Every reason sendRestoreRequestAlert can skip — fixed strings, safe to persist in the authorization trail. */
export const RESTORE_REQUEST_ALERT_SKIP_REASONS = ["no mailer", "no other recipients", "alert error"] as const;
export type RestoreRequestAlertSkipReason = (typeof RESTORE_REQUEST_ALERT_SKIP_REASONS)[number];

/**
 * Code-free "a restore was requested" alert. Contains no authorization code
 * and no links — only who, when, from where, and which backup.
 */
export async function sendRestoreRequestAlert(
  deps: { prisma: PrismaClient; mailer: Mailer | null | undefined; env: Record<string, string | undefined>; now: () => Date },
  info: { requestId: string; requesterEmail: string | null; backupTimestampId: string; ipAddress: string | null; userAgent: string | null },
): Promise<{ sent: number; failed: number; skipped?: RestoreRequestAlertSkipReason }> {
  if (!deps.mailer) return { sent: 0, failed: 0, skipped: "no mailer" };
  try {
    const recipients = await resolveRestoreRequestAlertRecipients(deps.prisma, deps.env, info.requesterEmail);
    if (recipients.length === 0) return { sent: 0, failed: 0, skipped: "no other recipients" };
    const at = deps.now().toISOString();
    const lines = [
      `Requested by: ${info.requesterEmail ?? "unknown"}`,
      `Backup: ${info.backupTimestampId}`,
      `Time: ${at}`,
      `IP address: ${info.ipAddress ?? "unknown"}`,
      `Browser: ${(info.userAgent ?? "unknown").slice(0, 200)}`,
      `Restore request: ${info.requestId}`,
    ];
    const warning =
      "If this restore was not expected, contact the requester immediately and review SUPER_ADMIN access. " +
      "The requester can cancel it from the Backup & Recovery Center; this email contains no authorization code.";
    const subject = "[Bitoron backups] A database restore was requested";
    const text = ["A restore of the Bitoron.bd application database was requested.", "", ...lines, "", warning].join("\n");
    const html =
      `<p><strong>A restore of the Bitoron.bd application database was requested.</strong></p>` +
      `<ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>` +
      `<p>${escapeHtml(warning)}</p>`;
    let sent = 0;
    let failed = 0;
    for (const to of recipients) {
      const r = await deps.mailer({ to, subject, html, text, template: "restore-request-alert", relatedType: "RestoreRequestAlert", relatedId: info.requestId });
      if (r.success) sent++;
      else failed++;
    }
    return { sent, failed };
  } catch (err) {
    console.error("[backup] Failed to send restore request alert:", err instanceof Error ? err.message : err);
    return { sent: 0, failed: 0, skipped: "alert error" };
  }
}

export async function sendBackupAlert(
  deps: { prisma: PrismaClient; mailer: Mailer | null | undefined; env: Record<string, string | undefined>; now: () => Date },
  alert: { kind: BackupAlertKind; subject: string; lines: string[]; dedupeKey?: string; minIntervalMinutes?: number; relatedId?: string },
): Promise<{ sent: number; skipped?: string }> {
  if (!deps.mailer) return { sent: 0, skipped: "no mailer" };
  const key = alert.dedupeKey ?? alert.kind;
  const now = deps.now();

  try {
    if (alert.minIntervalMinutes && alert.minIntervalMinutes > 0) {
      const state = await deps.prisma.systemSetting.findUnique({ where: { key: ALERT_STATE_KEY } });
      const last = (state?.value as Record<string, string> | null)?.[key];
      if (last && now.getTime() - new Date(last).getTime() < alert.minIntervalMinutes * 60 * 1000) {
        return { sent: 0, skipped: "deduplicated" };
      }
    }

    const recipients = await resolveAlertRecipients(deps.prisma, deps.env);
    if (recipients.length === 0) return { sent: 0, skipped: "no recipients" };

    const subject = `[Bitoron backups] ${alert.subject}`;
    const text = [alert.subject, "", ...alert.lines, "", `Time: ${now.toISOString()}`, "Open /admin/backup-recovery for details."].join("\n");
    const html = `<p><strong>${escapeHtml(alert.subject)}</strong></p><ul>${alert.lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul><p>Time: ${now.toISOString()}</p><p>Open /admin/backup-recovery for details.</p>`;
    let sent = 0;
    for (const to of recipients) {
      const r = await deps.mailer({ to, subject, html, text, template: `backup-alert-${alert.kind.toLowerCase()}`, relatedType: "BackupAlert", relatedId: alert.relatedId });
      if (r.success) sent++;
    }

    if (alert.minIntervalMinutes && sent > 0) {
      const state = await deps.prisma.systemSetting.findUnique({ where: { key: ALERT_STATE_KEY } });
      const value = { ...((state?.value as Record<string, string> | null) ?? {}), [key]: now.toISOString() };
      await deps.prisma.systemSetting.upsert({
        where: { key: ALERT_STATE_KEY },
        create: { key: ALERT_STATE_KEY, value, description: "Backup alert de-duplication state (automatic)." },
        update: { value },
      });
    }
    return { sent };
  } catch (err) {
    console.error("[backup] Failed to send backup alert:", err instanceof Error ? err.message : err);
    return { sent: 0, skipped: "alert error" };
  }
}
