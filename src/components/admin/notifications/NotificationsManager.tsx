"use client";

import { useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
  type AdminNotificationItem,
} from "@/app/actions/admin/notificationActions";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export default function NotificationsManager({ initialNotifications }: { initialNotifications: AdminNotificationItem[] }) {
  const [notifications, setNotifications] = useState(initialNotifications);
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  async function markRead(id: string) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
    await markNotificationReadAction(id);
  }

  async function markAllRead() {
    setNotifications((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() })));
    await markAllNotificationsReadAction();
  }

  if (notifications.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="No notifications"
        description="You're all caught up — nothing here yet."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {unreadCount > 0 && (
        <div className="flex justify-end">
          <Button variant="secondary" onClick={markAllRead}>
            <CheckCheck className="size-4" aria-hidden="true" />
            Mark all read ({unreadCount})
          </Button>
        </div>
      )}
      <ul className="flex flex-col divide-y divide-gray-100 rounded-2xl border border-gray-100 bg-white">
        {notifications.map((notification) => {
          const unread = !notification.readAt;
          return (
            <li
              key={notification.id}
              onClick={() => unread && markRead(notification.id)}
              className={`flex cursor-pointer items-start gap-3 p-4 transition-colors duration-150 hover:bg-gray-50/60 ${
                unread ? "bg-primary-50/30" : ""
              }`}
            >
              <span
                className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full ${
                  unread ? "bg-primary-50 text-primary-600" : "bg-gray-100 text-ink-400"
                }`}
              >
                <Bell className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink-900">{notification.title}</p>
                <p className="mt-0.5 text-sm text-ink-500">{notification.body}</p>
                <p className="mt-1 text-xs text-ink-400">{formatWhen(notification.createdAt)}</p>
              </div>
              {unread && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-500" aria-label="Unread" />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
