import type { Notification, NotificationType } from "@/lib/database";

export class NotificationService {
  private static notifications: Notification[] = [];

  public static sendNotification(params: {
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }): Notification {
    const { userId, type, title, body, data } = params;
    const now = new Date();

    const notification: Notification = {
      id: `ntf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId,
      type,
      title,
      body,
      data: data ?? null,
      readAt: null,
      createdAt: now,
    };

    this.notifications.unshift(notification);
    return notification;
  }

  public static getUserNotifications(userId: string): Notification[] {
    return this.notifications.filter((n) => n.userId === userId);
  }

  public static markAsRead(notificationId: string): boolean {
    const notification = this.notifications.find((n) => n.id === notificationId);
    if (notification) {
      notification.readAt = new Date();
      return true;
    }
    return false;
  }

  public static clearAll(): void {
    this.notifications = [];
  }
}
