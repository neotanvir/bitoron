import Link from "next/link";
import { Bell } from "lucide-react";
import WidgetCard from "@/components/admin/WidgetCard";
import type { Notification } from "@/lib/database";

interface NotificationPanelProps {
  notifications: Notification[];
}

// Notification types whose `data` payload is proven to carry a reliable
// `orderId` — see OrderNotificationService.ts's dispatchToRecipient() and
// notifyAdminTier(), both of which write `data: { orderId, orderNumber, ... }`
// for exactly these types. Deliberately an explicit allowlist rather than
// "any notification whose data happens to contain an orderId field" — keeps
// this scoped to notifications actually documented to carry one.
const ORDER_NOTIFICATION_TYPES = new Set(["ORDER_APPROVED", "ORDER_SHIPPED", "ORDER_DELIVERED", "ORDER_UPDATE"]);

/** Same deep-link target OrdersManager.tsx already reads via useSearchParams (see its "Deep-link support" comment) — already in production use from RecentOrdersWidget.tsx. */
function orderIdFor(notification: Notification): string | null {
  if (!ORDER_NOTIFICATION_TYPES.has(notification.type)) return null;
  const orderId = notification.data?.orderId;
  return typeof orderId === "string" && orderId.length > 0 ? orderId : null;
}

export default function NotificationPanel({ notifications }: NotificationPanelProps) {
  return (
    <WidgetCard title="Notifications" action={{ label: "View all", href: "/admin/notifications" }}>
      <ul className="flex flex-col divide-y divide-gray-50">
        {notifications.map((notification) => {
          const unread = notification.readAt === null;
          const orderId = orderIdFor(notification);
          const body = (
            <>
              <span
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${
                  unread ? "bg-primary-50 text-primary-600" : "bg-gray-100 text-ink-400"
                }`}
              >
                <Bell className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink-900">{notification.title}</p>
                <p className="text-xs text-ink-500">{notification.body}</p>
              </div>
              {unread && (
                <span
                  className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-500"
                  aria-label="Unread"
                />
              )}
            </>
          );

          if (orderId) {
            return (
              <li key={notification.id}>
                <Link
                  href={`/admin/orders?orderId=${orderId}`}
                  className="flex gap-3 rounded-md py-3 first:pt-0 last:pb-0 transition-colors hover:bg-gray-50/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                >
                  {body}
                </Link>
              </li>
            );
          }

          return (
            <li key={notification.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
              {body}
            </li>
          );
        })}
      </ul>
    </WidgetCard>
  );
}
