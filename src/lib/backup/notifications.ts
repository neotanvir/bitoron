import type { PrismaClient } from "@prisma/client";

/**
 * Backup/restore alerting through the application's existing email service
 * (no third-party services). Recipients: BACKUP_ALERT_EMAILS (comma-separated)
 * or, when unset, every SUPER_ADMIN with a deliverable email address.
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
  const admins = await prisma.userRole.findMany({
    where: { role: { name: "SUPER_ADMIN" } },
    select: { user: { select: { email: true, status: true } } },
  });
  return Array.from(
    new Set(
      admins
        .map((a) => a.user.email)
        .filter((e): e is string => typeof e === "string" && e.includes("@") && !e.endsWith(PHONE_EMAIL_DOMAIN)),
    ),
  );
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
