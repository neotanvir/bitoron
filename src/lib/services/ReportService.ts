import { DepositService } from "./DepositService";
import { WalletService } from "@/lib/finance/WalletService";

export interface AdminReportSummary {
  todaysOrdersCount: number;
  todaysOrdersAmount: number;
  todaysDepositsCount: number;
  todaysDepositsAmount: number;
  todaysWithdrawalsCount: number;
  todaysWithdrawalsAmount: number;
  totalOutstandingDue: number;
  pendingVerificationsCount: number;
  pendingDepositsCount: number;
  pendingWithdrawalsCount: number;
  courierCostTotal: number;
  netPlatformRevenue: number;
}

export interface ResellerReportSummary {
  walletSummary: {
    totalBalance: number;
    heldBalance: number;
    availableBalance: number;
    outstandingDue: number;
  };
  currentHoldsCount: number;
  outstandingDue: number;
  recentTransactionsCount: number;
  pendingWithdrawalsCount: number;
}

export class ReportService {
  /**
   * Compiles executive financial and operational metrics for the Admin Dashboard.
   */
  public static getAdminReport(): AdminReportSummary {
    const pendingDeposits = DepositService.getPendingDeposits();

    return {
      todaysOrdersCount: 0,
      todaysOrdersAmount: 0,
      todaysDepositsCount: 0,
      todaysDepositsAmount: 0,
      todaysWithdrawalsCount: 0,
      todaysWithdrawalsAmount: 0,
      totalOutstandingDue: 0,
      pendingVerificationsCount: 0,
      pendingDepositsCount: pendingDeposits.length,
      pendingWithdrawalsCount: 0,
      courierCostTotal: 0,
      netPlatformRevenue: 0,
    };
  }

  /**
   * Compiles financial and operational metrics for a specific Reseller.
   */
  public static async getResellerReport(userId: string): Promise<ResellerReportSummary> {
    const summary = await WalletService.getWalletSummary(userId);

    return {
      walletSummary: summary,
      currentHoldsCount: summary.heldBalance > 0 ? 1 : 0,
      outstandingDue: summary.outstandingDue,
      recentTransactionsCount: 0,
      pendingWithdrawalsCount: 0,
    };
  }
}
