import "server-only";
import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";

export const ORDER_NOTIFICATION_RECEIVERS_SETTING_KEY = "order_notification_receiver_emails";

const repository = new PrismaSystemSettingRepository();

/**
 * Admin-configured, always-present receiver list for internal/business order
 * notifications (Phase 4A) — deliberately independent of any customer or
 * admin-user email: a business inbox or non-login stakeholder can be a
 * receiver, and this list is the one place that decides who gets notified
 * about a new order, separate from who holds ADMIN/SUPER_ADMIN/MANAGER.
 */
export async function getOrderNotificationReceiverEmails(): Promise<string[]> {
  const setting = await repository.findByKey(ORDER_NOTIFICATION_RECEIVERS_SETTING_KEY);
  if (!Array.isArray(setting?.value)) return [];
  return setting.value.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

/** Persists the admin-edited receiver list. Deduplicated; who changed it is recorded via `AuditLogService` by the calling action. */
export async function setOrderNotificationReceiverEmails(emails: string[]): Promise<string[]> {
  const deduped = [...new Set(emails.map((email) => email.trim()).filter(Boolean))];
  await repository.setSetting(
    ORDER_NOTIFICATION_RECEIVERS_SETTING_KEY,
    deduped,
    "Email addresses that receive internal new-order notifications, independent of customer or admin-user email.",
  );
  return deduped;
}
