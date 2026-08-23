/**
 * Enumerations shared by the domain models. Each is declared as a `readonly`
 * tuple plus a derived string-literal union, so the values are usable at
 * runtime (validation, dropdowns) while the union type stays exact. The values
 * match the Prisma `enum` definitions one-to-one.
 */

export const USER_STATUSES = ["ACTIVE", "INACTIVE", "SUSPENDED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const ADDRESS_TYPES = ["SHIPPING", "BILLING"] as const;
export type AddressType = (typeof ADDRESS_TYPES)[number];

export const PRODUCT_STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED", "OUT_OF_STOCK"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const CART_STATUSES = ["ACTIVE", "CONVERTED", "ABANDONED"] as const;
export type CartStatus = (typeof CART_STATUSES)[number];

export const ORDER_STATUSES = [
  "PENDING",
  "HOLD_APPLIED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
  "REFUNDED",
  "CLOSED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "PENDING",
  "AUTHORIZED",
  "PAID",
  "FAILED",
  "REFUNDED",
  "PARTIALLY_REFUNDED",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = [
  "COD",
  "SSLCOMMERZ",
  "STRIPE",
  "BKASH",
  "NAGAD",
  "WALLET",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const COUPON_TYPES = ["PERCENTAGE", "FIXED"] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

export const RESELLER_STATUSES = ["PENDING", "ACTIVE", "SUSPENDED", "REJECTED"] as const;
export type ResellerStatus = (typeof RESELLER_STATUSES)[number];

export const WALLET_TRANSACTION_TYPES = [
  "deposit",
  "hold",
  "release",
  "refund",
  "withdrawal",
  "adjustment",
  "delivery_deduction",
  "deposit_refund",
  "delivery_cost_deduction",
] as const;
export type WalletTransactionType = (typeof WALLET_TRANSACTION_TYPES)[number];

export const WALLET_TRANSACTION_STATUSES = [
  "HELD",
  "RELEASED",
  "CONSUMED",
  "COMPLETED",
  "REVERSED",
  "PENDING",
] as const;
export type WalletTransactionStatus = (typeof WALLET_TRANSACTION_STATUSES)[number];

export const LEDGER_TRANSACTION_TYPES = [
  "deposit",
  "hold",
  "release",
  "refund",
  "withdrawal",
  "adjustment",
  "delivery_deduction",
  "deposit_refund",
  "delivery_cost_deduction",
] as const;
export type LedgerTransactionType = (typeof LEDGER_TRANSACTION_TYPES)[number];

export const DEPOSIT_REQUEST_STATUSES = [
  "Pending",
  "Approved",
  "Rejected",
] as const;
export type DepositRequestStatus = (typeof DEPOSIT_REQUEST_STATUSES)[number];

export const WITHDRAWAL_REQUEST_STATUSES = [
  "Pending",
  "Approved",
  "Rejected",
  "Paid",
] as const;
export type WithdrawalRequestStatus = (typeof WITHDRAWAL_REQUEST_STATUSES)[number];

export const ORDER_FINANCIAL_STATUSES = [
  "Pending",
  "Held",
  "Settled",
  "Outstanding Due",
  "Cancelled",
  "Hold", // back-compat alias
  "PENDING", // back-compat alias
  "HELD", // back-compat alias
  "SETTLED", // back-compat alias
  "CANCELLED", // back-compat alias
  "OUTSTANDING_DUE", // back-compat alias
  "PendingSettlement", // back-compat alias
] as const;
export type OrderFinancialStatus = (typeof ORDER_FINANCIAL_STATUSES)[number];

export const SUPPORTED_WITHDRAWAL_METHODS = [
  "bKash",
  "Nagad",
  "Rocket",
  "Bank",
] as const;
export type SupportedWithdrawalMethod = (typeof SUPPORTED_WITHDRAWAL_METHODS)[number];

export const WITHDRAWAL_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "PROCESSING",
  "COMPLETED",
  "REJECTED",
] as const;
export type WithdrawalStatus = (typeof WITHDRAWAL_STATUSES)[number];

export const WITHDRAWAL_METHODS = ["BANK_TRANSFER", "BKASH", "NAGAD"] as const;
export type WithdrawalMethod = (typeof WITHDRAWAL_METHODS)[number];

export const REVIEW_STATUSES = ["PENDING", "PUBLISHED", "REJECTED"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  "WALLET_CREDITED",
  "DEPOSIT_APPROVED",
  "ORDER_APPROVED",
  "ORDER_SHIPPED",
  "ORDER_DELIVERED",
  "WITHDRAWAL_APPROVED",
  "WITHDRAWAL_REJECTED",
  "WITHDRAWAL_PAID",
  "OUTSTANDING_DUE_CREATED",
  "ORDER_UPDATE",
  "PAYMENT",
  "COMMISSION",
  "PROMOTION",
  "SYSTEM",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
