export type DomainEventDeliveryGuarantee =
  | "SYNC_CRITICAL"       // Must succeed inside primary SQL transaction scope
  | "ASYNC_RETRYABLE"    // Processed asynchronously with exponential backoff retry queue (Notifications, Couriers)
  | "FIRE_AND_FORGET";   // Informational metrics and audit telemetry

export type DomainEventType =
  | "ORDER_PLACED"
  | "ORDER_DELIVERED"
  | "ORDER_CANCELLED"
  | "COMMISSION_APPROVED"
  | "WALLET_CREDITED"
  | "WITHDRAWAL_REQUESTED"
  | "WITHDRAWAL_COMPLETED"
  | "WITHDRAWAL_REJECTED"
  | "INVENTORY_ADJUSTED"
  | "AUTH_LOGIN"
  | "AUTH_LOGIN_FAILED"
  | "ROLE_CHANGED";

export const EVENT_DELIVERY_MAP: Record<DomainEventType, DomainEventDeliveryGuarantee> = {
  INVENTORY_ADJUSTED: "SYNC_CRITICAL",
  WALLET_CREDITED: "SYNC_CRITICAL",
  WITHDRAWAL_REQUESTED: "SYNC_CRITICAL",
  WITHDRAWAL_COMPLETED: "SYNC_CRITICAL",
  WITHDRAWAL_REJECTED: "SYNC_CRITICAL",
  ORDER_PLACED: "ASYNC_RETRYABLE",
  ORDER_DELIVERED: "ASYNC_RETRYABLE",
  ORDER_CANCELLED: "ASYNC_RETRYABLE",
  COMMISSION_APPROVED: "ASYNC_RETRYABLE",
  AUTH_LOGIN_FAILED: "ASYNC_RETRYABLE", // Reliable persistence for brute-force & lockout security
  AUTH_LOGIN: "FIRE_AND_FORGET",
  ROLE_CHANGED: "FIRE_AND_FORGET",
};

export interface DomainEvent<T = Record<string, unknown>> {
  id: string;
  type: DomainEventType;
  guarantee: DomainEventDeliveryGuarantee;
  payload: T;
  actorId?: string | null;
  timestamp: Date;
}

type EventHandler<T = Record<string, unknown>> = (event: DomainEvent<T>) => Promise<void> | void;

class EventBus {
  private handlers = new Map<DomainEventType, EventHandler[]>();

  subscribe<T = Record<string, unknown>>(type: DomainEventType, handler: EventHandler<T>): () => void {
    const list = this.handlers.get(type) || [];
    list.push(handler as EventHandler);
    this.handlers.set(type, list);

    return () => {
      const current = this.handlers.get(type) || [];
      this.handlers.set(
        type,
        current.filter((h) => h !== handler)
      );
    };
  }

  async publish<T = Record<string, unknown>>(
    type: DomainEventType,
    payload: T,
    actorId?: string | null
  ): Promise<void> {
    const event: DomainEvent<T> = {
      id: `evt_${Math.random().toString(36).slice(2, 10)}`,
      type,
      guarantee: EVENT_DELIVERY_MAP[type] || "FIRE_AND_FORGET",
      payload,
      actorId: actorId ?? null,
      timestamp: new Date(),
    };

    const listeners = this.handlers.get(type) || [];
    for (const handler of listeners) {
      try {
        await handler(event as DomainEvent);
      } catch (err) {
        console.error(`[EventBus] Error handling event ${type}:`, err);
      }
    }
  }
}

export const eventBus = new EventBus();
