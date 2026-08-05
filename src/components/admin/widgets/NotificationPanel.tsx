import { Bell } from "lucide-react";
import WidgetCard from "@/components/admin/WidgetCard";
import type { Notification } from "@/lib/database";

interface NotificationPanelProps {
  notifications: Notification[];
}

export default function NotificationPanel({ notifications }: NotificationPanelProps) {
  return (
    <WidgetCard title="Notifications" action={{ label: "View all", href: "/admin/notifications" }}>
      <ul className="flex flex-col divide-y divide-gray-50">
        {notifications.map((notification) => {
          const unread = notification.readAt === null;
          return (
            <li key={notification.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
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
            </li>
          );
        })}
      </ul>
    </WidgetCard>
  );
}
