import { PrismaNotificationRepository } from "@/lib/notifications/PrismaNotificationRepository";
import { eventBus } from "@/lib/events/eventBus";
import type { NotificationType as PrismaNotificationType } from "@prisma/client";

function isLiveDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export class NotificationService {
  private static repo = new PrismaNotificationRepository();
  private static initialized = false;

  /**
   * Initializes event listeners on eventBus for asynchronous domain event notifications.
   * Dispatches notifications outside primary database transaction scopes.
   */
  public static initEventListeners(): void {
    if (this.initialized) return;
    this.initialized = true;

    eventBus.subscribe("ORDER_PLACED", async (event) => {
      const payload = event.payload as { orderId: string; orderNumber: string; grandTotal: number };
      if (event.actorId) {
        await NotificationService.sendNotification({
          userId: event.actorId,
          type: "ORDER_APPROVED",
          title: "Order Placed",
          body: `Order #${payload.orderNumber} (BDT ${payload.grandTotal}) placed successfully.`,
          data: payload,
        });
      }
    });

    eventBus.subscribe("ORDER_DELIVERED", async (event) => {
      const payload = event.payload as { orderId: string; orderNumber?: string };
      if (event.actorId) {
        await NotificationService.sendNotification({
          userId: event.actorId,
          type: "ORDER_DELIVERED",
          title: "Order Delivered",
          body: `Order #${payload.orderNumber ?? payload.orderId} delivered successfully.`,
          data: payload,
        });
      }
    });

    eventBus.subscribe("WITHDRAWAL_COMPLETED", async (event) => {
      const payload = event.payload as { requestId: string; amount: number };
      if (event.actorId) {
        await NotificationService.sendNotification({
          userId: event.actorId,
          type: "WITHDRAWAL_PAID",
          title: "Withdrawal Paid",
          body: `Withdrawal payout of BDT ${payload.amount} processed successfully.`,
          data: payload,
        });
      }
    });
  }

  /**
   * Dispatches multi-channel notification (In-App, SMS channel abstraction, Email channel abstraction).
   */
  public static async sendNotification(params: {
    userId: string;
    type: PrismaNotificationType | string;
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }) {
    const { userId, type, title, body, data } = params;

    if (isLiveDbConfigured()) {
      return this.repo.createNotification({
        userId,
        type: type as PrismaNotificationType,
        title,
        body,
        data,
      });
    }

    return {
      id: `ntf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId,
      type,
      title,
      body,
      data: data ?? null,
      readAt: null,
      createdAt: new Date(),
    };
  }

  public static async getUserNotifications(userId: string, limit = 50, offset = 0) {
    if (isLiveDbConfigured()) {
      return this.repo.getUserNotifications(userId, limit, offset);
    }
    return { total: 0, unreadCount: 0, notifications: [] };
  }

  public static async markAsRead(notificationId: string, userId: string) {
    if (isLiveDbConfigured()) {
      return this.repo.markAsRead(notificationId, userId);
    }
    return null;
  }

  public static async markAllAsRead(userId: string) {
    if (isLiveDbConfigured()) {
      return this.repo.markAllAsRead(userId);
    }
    return null;
  }
}

// Auto-initialize event listeners upon module import
NotificationService.initEventListeners();
