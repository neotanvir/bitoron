import type {
  Address,
  Cart,
  CartItem,
  Coupon,
  ID,
  Order,
  OrderItem,
  OrderStatus,
  Payment,
} from "@/lib/database";
import type { CreateInput, PaginatedResult, Pagination, Repository } from "./base";

export interface AddressRepository extends Repository<Address> {
  listByUser(userId: ID): Promise<Address[]>;
  findDefault(userId: ID): Promise<Address | null>;
}

export interface CartRepository extends Repository<Cart> {
  findActiveByUser(userId: ID): Promise<Cart | null>;
  findBySession(sessionId: string): Promise<Cart | null>;
  listItems(cartId: ID): Promise<CartItem[]>;
  addItem(cartId: ID, input: CreateInput<CartItem>): Promise<CartItem>;
  updateItemQuantity(itemId: ID, quantity: number): Promise<CartItem>;
  removeItem(itemId: ID): Promise<void>;
  clear(cartId: ID): Promise<void>;
}

export interface OrderQuery {
  userId?: ID;
  resellerId?: ID;
  status?: OrderStatus;
  pagination?: Pagination;
}

export interface OrderRepository extends Repository<Order> {
  findByOrderNumber(orderNumber: string): Promise<Order | null>;
  query(params: OrderQuery): Promise<PaginatedResult<Order>>;
  listItems(orderId: ID): Promise<OrderItem[]>;
  updateStatus(orderId: ID, status: OrderStatus): Promise<Order>;
}

export interface PaymentRepository extends Repository<Payment> {
  listByOrder(orderId: ID): Promise<Payment[]>;
  findByTransactionId(transactionId: string): Promise<Payment | null>;
}

export interface CouponRepository extends Repository<Coupon> {
  findByCode(code: string): Promise<Coupon | null>;
  incrementUsage(couponId: ID): Promise<void>;
}
