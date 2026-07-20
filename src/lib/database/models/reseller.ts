import type { ID, JsonObject, Money, Timestamps } from "../common";
import type {
  CommissionStatus,
  ResellerStatus,
  WalletTransactionReason,
  WalletTransactionType,
  WithdrawalMethod,
  WithdrawalStatus,
} from "../enums";

/** A user's reseller profile (1:1 with User). */
export interface Reseller extends Timestamps {
  id: ID;
  /** Unique — one reseller profile per user. */
  userId: ID;
  storeName: string | null;
  /** Unique when present, URL-safe. */
  storeSlug: string | null;
  status: ResellerStatus;
  /** Default commission percentage (0–100). */
  commissionRate: number;
  approvedAt: Date | null;
}

/** Commission earned by a reseller on an order. */
export interface Commission extends Timestamps {
  id: ID;
  resellerId: ID;
  orderId: ID;
  amount: Money;
  /** Rate applied at the time of accrual. */
  rate: number;
  status: CommissionStatus;
  approvedAt: Date | null;
  paidAt: Date | null;
}

/** A reseller's earnings wallet (1:1 with Reseller). */
export interface Wallet extends Timestamps {
  id: ID;
  /** Unique — one wallet per reseller. */
  resellerId: ID;
  /** Cleared, withdrawable balance. */
  balance: Money;
  /** Accrued but not yet cleared (e.g. pending commissions). */
  pendingBalance: Money;
  currency: string;
}

/** Immutable ledger entry for a wallet — the source of truth for balances. */
export interface WalletTransaction {
  id: ID;
  walletId: ID;
  type: WalletTransactionType;
  reason: WalletTransactionReason;
  amount: Money;
  /** Wallet balance immediately after this entry. */
  balanceAfter: Money;
  /** Related order/withdrawal id, when applicable. */
  referenceId: ID | null;
  description: string | null;
  createdAt: Date;
}

/** A reseller's request to cash out wallet funds. */
export interface Withdrawal extends Timestamps {
  id: ID;
  resellerId: ID;
  walletId: ID;
  amount: Money;
  status: WithdrawalStatus;
  method: WithdrawalMethod;
  /** Payout destination details (bank account / mobile wallet number). */
  destination: JsonObject;
  requestedAt: Date;
  processedAt: Date | null;
  note: string | null;
}
