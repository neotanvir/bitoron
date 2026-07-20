import type { ID, JsonObject, Timestamps } from "../common";
import type { NotificationType, ReviewStatus } from "../enums";

export interface Review extends Timestamps {
  id: ID;
  productId: ID;
  userId: ID;
  /** Links to the purchased line for "verified purchase", null otherwise. */
  orderItemId: ID | null;
  /** 1–5. */
  rating: number;
  title: string | null;
  body: string;
  status: ReviewStatus;
}

/**
 * A wishlisted product for a user. Modeled as a per-user/per-product row
 * (unique on userId+productId) rather than a container + items, since the
 * storefront only needs a single default wishlist.
 */
export interface Wishlist {
  id: ID;
  userId: ID;
  productId: ID;
  createdAt: Date;
}

export interface Notification {
  id: ID;
  userId: ID;
  type: NotificationType;
  title: string;
  body: string;
  /** Type-specific payload, e.g. `{ orderId }`. */
  data: JsonObject | null;
  /** Null until the user reads it. */
  readAt: Date | null;
  createdAt: Date;
}
