import type { ID, Money, Timestamps } from "../common";
import type {
  OrderFinancialStatus,
  WithdrawalRequestStatus,
} from "../enums";

import type { Wallet, WalletTransaction } from "./reseller";
export type { Wallet, WalletTransaction };

/** Reseller cash-out withdrawal request. */
export interface WithdrawalRequest extends Timestamps {
  id: ID;
  walletId: ID;
  amount: Money;
  paymentMethod: string;
  accountNumber: string;
  status: WithdrawalRequestStatus;
  requestedAt: Date;
  processedAt: Date | null;
  processedBy: string | null;
  remarks: string | null;
}

/** Configurable financial settings. */
export interface FinanceSettings {
  securityDepositPerOrder: Money;
  minWithdrawalAmount: Money;
  supportedWithdrawalMethods: string[];
}

/** Financial summary helper object for Verified Reseller Platform. */
export interface WalletSummary {
  totalBalance: Money;
  heldBalance: Money;
  availableBalance: Money;
  outstandingDue: Money;
}

/** Order financial fields extension. */
export interface OrderFinancialFields {
  securityDeposit: Money;
  deliveryCost: Money;
  depositRefund: Money;
  financialStatus: OrderFinancialStatus;
  settledAt: Date | null;
  settledBy: string | null;
}
