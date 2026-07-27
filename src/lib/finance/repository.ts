import type {
  Order,
  Wallet,
  WalletTransaction,
  WithdrawalRequest,
} from "@/lib/database";

class FinanceRepository {
  private wallets: Map<string, Wallet> = new Map(); // Keyed by userId
  private walletById: Map<string, Wallet> = new Map(); // Keyed by wallet id
  private transactions: WalletTransaction[] = [];
  private withdrawalRequests: Map<string, WithdrawalRequest> = new Map();
  private orders: Map<string, Order> = new Map();

  /** Clear all mock data (for testing) */
  public clearAll(): void {
    this.wallets.clear();
    this.walletById.clear();
    this.transactions = [];
    this.withdrawalRequests.clear();
    this.orders.clear();
  }

  // --- Wallet Operations ---

  public getWalletByUserId(userId: string): Wallet | null {
    return this.wallets.get(userId) ?? null;
  }

  public getWalletById(id: string): Wallet | null {
    return this.walletById.get(id) ?? null;
  }

  public saveWallet(wallet: Wallet): Wallet {
    const updated = { ...wallet, updatedAt: new Date() };
    this.wallets.set(wallet.userId, updated);
    this.walletById.set(wallet.id, updated);
    return updated;
  }

  public getAllWallets(): Wallet[] {
    return Array.from(this.walletById.values());
  }

  // --- Ledger Transaction Operations ---

  public addTransaction(transaction: WalletTransaction): WalletTransaction {
    this.transactions.push(transaction);
    return transaction;
  }

  public getTransactionsByWalletId(walletId: string): WalletTransaction[] {
    return this.transactions.filter((tx) => tx.walletId === walletId);
  }

  // --- Withdrawal Request Operations ---

  public saveWithdrawalRequest(request: WithdrawalRequest): WithdrawalRequest {
    const updated = { ...request, updatedAt: new Date() };
    this.withdrawalRequests.set(request.id, updated);
    return updated;
  }

  public getWithdrawalRequestById(id: string): WithdrawalRequest | null {
    return this.withdrawalRequests.get(id) ?? null;
  }

  public getAllWithdrawalRequests(): WithdrawalRequest[] {
    return Array.from(this.withdrawalRequests.values());
  }

  // --- Order Operations ---

  public saveOrder(order: Order): Order {
    const updated = { ...order, updatedAt: new Date() };
    this.orders.set(order.id, updated);
    return updated;
  }

  public getOrderById(id: string): Order | null {
    return this.orders.get(id) ?? null;
  }
}

export const financeRepository = new FinanceRepository();
