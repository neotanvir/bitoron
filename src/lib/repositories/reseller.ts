import type {
  Commission,
  CommissionStatus,
  ID,
  Reseller,
  Wallet,
  WalletTransaction,
  Withdrawal,
  WithdrawalStatus,
} from "@/lib/database";
import type { CreateInput, PaginatedResult, Pagination, Repository } from "./base";

export interface ResellerRepository extends Repository<Reseller> {
  findByUser(userId: ID): Promise<Reseller | null>;
  findByStoreSlug(storeSlug: string): Promise<Reseller | null>;
}

export interface CommissionQuery {
  resellerId?: ID;
  status?: CommissionStatus;
  pagination?: Pagination;
}

export interface CommissionRepository extends Repository<Commission> {
  query(params: CommissionQuery): Promise<PaginatedResult<Commission>>;
  updateStatus(commissionId: ID, status: CommissionStatus): Promise<Commission>;
}

export interface WalletRepository extends Repository<Wallet> {
  findByReseller(resellerId: ID): Promise<Wallet | null>;
  listTransactions(walletId: ID, pagination?: Pagination): Promise<PaginatedResult<WalletTransaction>>;
  /** Appends a ledger entry and updates the wallet balance atomically. */
  recordTransaction(
    walletId: ID,
    input: Omit<CreateInput<WalletTransaction>, "walletId" | "balanceAfter">,
  ): Promise<WalletTransaction>;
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
