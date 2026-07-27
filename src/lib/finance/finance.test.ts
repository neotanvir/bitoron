import {
  getFinanceSettings,
  resetFinanceSettings,
  updateFinanceSettings,
} from "./config";
import { financeRepository } from "./repository";
import { WalletService } from "./WalletService";
import { DepositService } from "../services/DepositService";
import { OrderService } from "../services/OrderService";
import { NotificationService } from "../services/NotificationService";
import { ReportService } from "../services/ReportService";

/**
 * Unit test suite for Verified Reseller Platform & Production Architecture.
 */
export function runWalletFinanceTests() {
  const log: string[] = [];

  function assert(condition: boolean, testName: string, failureMsg?: string) {
    if (!condition) {
      log.push(`❌ FAIL: ${testName} - ${failureMsg || "Assertion failed"}`);
      throw new Error(`Test failed: ${testName} - ${failureMsg}`);
    } else {
      log.push(`✅ PASS: ${testName}`);
    }
  }

  // Reset state before tests
  financeRepository.clearAll();
  resetFinanceSettings();
  DepositService.clearAll();
  OrderService.clearAll();
  NotificationService.clearAll();

  const userId = "reseller_verified_01";

  // 1. Initial wallet creation
  const wallet = WalletService.getOrCreateWallet(userId);
  assert(wallet.userId === userId, "Wallet creation - userId match");
  assert(wallet.totalBalance === 0, "Wallet creation - initial totalBalance 0");
  assert(wallet.availableBalance === 0, "Wallet creation - initial availableBalance 0");
  assert(wallet.heldBalance === 0, "Wallet creation - initial heldBalance 0");
  assert(wallet.outstandingDue === 0, "Wallet creation - initial outstandingDue 0");

  // 2. Deposit funds
  const depositRes = WalletService.deposit(userId, 1000, { remarks: "Seed deposit" });
  assert(depositRes.wallet.availableBalance === 1000, "Deposit - available balance 1000");
  assert(depositRes.transaction.type === "deposit", "Deposit - ledger type is 'deposit'");

  // 3. Phase 2 Manual Deposit Request Workflow
  const depReq = DepositService.submitDepositRequest({
    userId,
    amount: 500,
    paymentMethod: "bKash",
    transactionId: "TX123456789",
    remarks: "Manual bKash deposit",
  });
  assert(depReq.status === "Pending", "Deposit Request - submitted as Pending");

  const approvedDep = DepositService.approveDeposit(depReq.id, "admin_approver");
  assert(approvedDep.request.status === "Approved", "Deposit Request - status updated to Approved");
  assert(WalletService.getAvailableBalance(userId) === 1500, "Deposit Request - wallet credited to 1500 BDT");

  const notifications = NotificationService.getUserNotifications(userId);
  assert(notifications.length > 0, "Notification - DEPOSIT_APPROVED notification created");

  // 4. Phase 3 Order Placement with Security Deposit Hold & Order Timeline
  const { order: order1, timeline: tml1 } = OrderService.placeOrder({
    userId,
    items: [{ productId: "p1", productName: "Smart Watch", unitPrice: 1200, unitCost: 800, quantity: 1 }],
    shippingAddressId: "addr_1",
  });

  assert(order1.status === "HOLD_APPLIED", "Order 1 - status is HOLD_APPLIED");
  assert(order1.financialStatus === "Held", "Order 1 - financial status is Held");
  assert(tml1.status === "HOLD_APPLIED", "Order 1 Timeline - status recorded");
  assert(WalletService.getAvailableBalance(userId) === 1300, "Order 1 - security deposit (200) held from balance");

  // 5. Order Status Progression & Timeline Update
  OrderService.updateOrderStatus(order1.id, "CONFIRMED", "admin_logistics");
  OrderService.updateOrderStatus(order1.id, "PROCESSING", "admin_logistics");
  OrderService.updateOrderStatus(order1.id, "PACKED", "admin_logistics");
  const { order: shippedOrder, timeline: tml2 } = OrderService.updateOrderStatus(order1.id, "SHIPPED", "admin_logistics");
  assert(shippedOrder.status === "SHIPPED", "Order 1 - status updated to SHIPPED");
  assert(tml2.status === "SHIPPED", "Order 1 Timeline - SHIPPED entry added");

  // 6. Order Settlement
  const { order: settledOrder, settlement } = OrderService.settleOrder({
    orderId: order1.id,
    deliveryCost: 60,
    settledBy: "admin_finance",
  });

  assert(settledOrder.financialStatus === "Settled", "Order 1 - financial status Settled");
  assert(settledOrder.status === "CLOSED", "Order 1 - status CLOSED");
  assert(settlement.depositRefund === 140, "Settlement - deposit refund 140 BDT");
  assert(WalletService.getAvailableBalance(userId) === 1440, "Wallet - available balance updated to 1440 BDT");

  // 7. Order Settlement with Delivery Cost > Security Deposit -> Outstanding Due
  const { order: order2 } = OrderService.placeOrder({
    userId,
    items: [{ productId: "p2", productName: "Wireless Earbuds", unitPrice: 800, unitCost: 500, quantity: 1 }],
    shippingAddressId: "addr_2",
  });

  const { settlement: settlement2 } = OrderService.settleOrder({
    orderId: order2.id,
    deliveryCost: 350,
    settledBy: "admin_finance",
  });

  assert(settlement2.outstandingDueIncurred === 150, "Settlement 2 - Outstanding Due 150 BDT incurred");
  assert(WalletService.getWalletSummary(userId).outstandingDue === 150, "Wallet - Outstanding Due 150 BDT tracked");

  // 8. Order Placement Blocking while Outstanding Due > 0
  let blocked = false;
  try {
    OrderService.placeOrder({
      userId,
      items: [{ productId: "p3", productName: "Blocked Order Item", unitPrice: 500, unitCost: 300, quantity: 1 }],
      shippingAddressId: "addr_3",
    });
  } catch (err: unknown) {
    blocked = (err as Error).message.includes("uncleared Outstanding Due");
  }
  assert(blocked, "Order placement - blocked when reseller has Outstanding Due > 0");

  // 9. Clear Outstanding Due
  WalletService.clearOutstandingDue(userId, 150);
  assert(WalletService.getWalletSummary(userId).outstandingDue === 0, "Outstanding Due - cleared to 0");

  // 10. Phase 5 Report Summary Verification
  const adminReport = ReportService.getAdminReport();
  assert(adminReport !== undefined, "Admin Report - compiled successfully");

  const resellerReport = ReportService.getResellerReport(userId);
  assert(resellerReport.walletSummary.availableBalance === 1240, "Reseller Report - available balance match");

  // 11. Configurable Admin Settings
  updateFinanceSettings({ securityDepositPerOrder: 300 });
  assert(getFinanceSettings().securityDepositPerOrder === 300, "Configurable Settings - security deposit 300");

  return { passed: true, log };
}

if (require.main === module) {
  try {
    const res = runWalletFinanceTests();
    console.log("=== BITORON PRODUCTION ARCHITECTURE TESTS ===");
    res.log.forEach((line) => console.log(line));
    console.log("\nALL TESTS PASSED SUCCESSFULLY!");
  } catch (err) {
    console.error("Test execution error:", err);
    process.exit(1);
  }
}
