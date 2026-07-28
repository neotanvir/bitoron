import type {
  ID,
  Order,
  Reseller,
  Wallet,
  WalletTransaction,
  Withdrawal,
  WithdrawalRequest,
  WithdrawalStatus,
} from "@/lib/database";
import type { CreateInput, PaginatedResult, Pagination, Repository } from "./base";

export interface ResellerRepository extends Repository<Reseller> {
  findByUser(userId: ID): Promise<Reseller | null>;
  findByStoreSlug(storeSlug: string): Promise<Reseller | null>;
}

export interface WalletRepository extends Repository<Wallet> {
  findByUser(userId: ID): Promise<Wallet | null>;
  findByReseller(resellerId: ID): Promise<Wallet | null>;
  getOrCreateWallet(userId: ID): Promise<Wallet>;
  listTransactions(walletId: ID, pagination?: Pagination): Promise<PaginatedResult<WalletTransaction>>;
  recordTransaction(
    walletId: ID,
    input: Omit<CreateInput<WalletTransaction>, "walletId" | "balanceAfter">,
  ): Promise<WalletTransaction>;

  /** Transactional persistence — accepts pre-computed domain values from services */
  depositWithTransaction(params: {
    userId: string;
    amount: number;
    updatedWallet: Wallet;
    reference?: string;
    remarks?: string;
    createdBy?: string;
  }): Promise<{ wallet: Wallet; transaction: WalletTransaction }>;

  holdWithTransaction(params: {
    userId: string;
    amount: number;
    updatedWallet: Wallet;
    orderId?: string;
    reference?: string;
    remarks?: string;
    createdBy?: string;
  }): Promise<{ wallet: Wallet; transaction: WalletTransaction }>;

  settleWithTransaction(params: {
    userId: string;
    orderId: string;
    securityDeposit: number;
    deliveryCost: number;
    updatedWallet: Wallet;
    transactionType: "deposit_refund" | "delivery_cost_deduction";
    transactionAmount: number;
    depositRefund: number;
    createdBy?: string;
  }): Promise<{ wallet: Wallet; transaction: WalletTransaction; order?: Order }>;

  payoutWithTransaction(params: {
    requestId: string;
    processedBy: string;
    updatedWallet: Wallet;
    remarks?: string;
  }): Promise<{ request: WithdrawalRequest; wallet?: Wallet; transaction?: WalletTransaction }>;

  clearOutstandingDueWithTransaction(params: {
    userId: string;
    amount: number;
    updatedWallet: Wallet;
    reference?: string;
    remarks?: string;
    createdBy?: string;
  }): Promise<{ wallet: Wallet; transaction: WalletTransaction }>;

  clearAll?(): void;
}

export interface WithdrawalQuery {
  resellerId?: ID;
  status?: WithdrawalStatus;
  pagination?: Pagination;
}

export interface WithdrawalRepository extends Repository<Withdrawal> {
  query(params: WithdrawalQuery): Promise<PaginatedResult<Withdrawal>>;
  updateStatus(withdrawalId: ID, status: WithdrawalStatus): Promise<Withdrawal>;
}
