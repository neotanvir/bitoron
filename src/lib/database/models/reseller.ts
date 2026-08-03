import type { ID, JsonObject, Money, Timestamps } from "../common";
import type {
  DepositRequestStatus,
  ResellerStatus,
  WalletTransactionType,
  WalletTransactionStatus,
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
  storeLogoUrl?: string | null;
  storeBannerUrl?: string | null;
  storeDescription?: string | null;
  status: ResellerStatus;
  verificationStatus?: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | null;
  walletId?: string | null;
  referralCode?: string | null;
  /** Unique permanent referral identifier (defaults to verified phone number). */
  referralNumber: string | null;
  tier?: string | null;
  dateOfBirth?: Date | null;
  gender?: string | null;
  district?: string | null;
  address?: string | null;
  whatsappNumber?: string | null;
  facebookProfile?: string | null;
  bkashNumber?: string | null;
  nagadNumber?: string | null;
  bankAccountDetails?: string | null;
  verifiedAt?: Date | null;
  approvedAt?: Date | null;
  approvedBy?: string | null;
  deletedAt?: Date | null;
}

/** A reseller's manual deposit request (Phase 2). */
export interface DepositRequest extends Timestamps {
  id: ID;
  walletId: ID;
  userId: ID;
  amount: Money;
  paymentMethod: string;
  transactionId: string;
  status: DepositRequestStatus;
  submittedAt: Date;
  processedAt: Date | null;
  processedBy: string | null;
  remarks: string | null;
}

/** A reseller's wallet. */
export interface Wallet extends Timestamps {
  id: ID;
  userId: ID;
  /** Unique when tied to a reseller profile. */
  resellerId: ID | null;
  totalBalance: Money;
  heldBalance: Money;
  availableBalance: Money;
  outstandingDue: Money;
  /** Cleared, withdrawable balance (back-compat alias for availableBalance). */
  balance: Money;
  /** Accrued but not yet cleared (back-compat alias for heldBalance). */
  pendingBalance: Money;
  currency: string;
}

/** Immutable ledger entry for a wallet — the source of truth for balances. */
export interface WalletTransaction {
  id: ID;
  walletId: ID;
  orderId: ID | null;
  type: WalletTransactionType;
  status?: WalletTransactionStatus;
  amount: Money;
  balanceBefore: Money;
  /** Wallet balance immediately after this entry. */
  balanceAfter: Money;
  reference?: string | null;
  /** Related order/withdrawal id, when applicable. */
  referenceId: ID | null;
  remarks?: string | null;
  description: string | null;
  createdBy?: string | null;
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
  processedBy?: string | null;
  note: string | null;
}
