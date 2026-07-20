import type {
  ID,
  Notification,
  Review,
  ReviewStatus,
  Wishlist,
} from "@/lib/database";
import type { PaginatedResult, Pagination, Repository } from "./base";

export interface ReviewQuery {
  productId?: ID;
  userId?: ID;
  status?: ReviewStatus;
  pagination?: Pagination;
}

export interface ReviewRepository extends Repository<Review> {
  query(params: ReviewQuery): Promise<PaginatedResult<Review>>;
  updateStatus(reviewId: ID, status: ReviewStatus): Promise<Review>;
}

export interface WishlistRepository extends Repository<Wishlist> {
  listByUser(userId: ID): Promise<Wishlist[]>;
  isWishlisted(userId: ID, productId: ID): Promise<boolean>;
  remove(userId: ID, productId: ID): Promise<void>;
}

export interface NotificationRepository extends Repository<Notification> {
  listByUser(userId: ID, pagination?: Pagination): Promise<PaginatedResult<Notification>>;
  countUnread(userId: ID): Promise<number>;
  markRead(notificationId: ID): Promise<void>;
  markAllRead(userId: ID): Promise<void>;
}
