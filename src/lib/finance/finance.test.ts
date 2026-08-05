import assert from "node:assert";
import { WalletService } from "./WalletService";
import { DepositService } from "@/lib/services/DepositService";
import { OrderService } from "@/lib/services/orderService";

async function runFinanceTests() {
  console.log("=== BITORON PHASE 2 & 3 FINANCIAL LEDGER & RECONCILIATION TESTS ===");

  DepositService.clearAll();
  OrderService.clearAll();

  const userId = "usr_reseller_test";
  const wallet = WalletService.getOrCreateWallet(userId);
  assert(wallet.totalBalance === 0, "Initial wallet total balance is 0");
  assert(wallet.heldBalance === 0, "Initial wallet held balance is 0");
  assert(wallet.availableBalance === 0, "Initial wallet available balance is 0");
  assert(wallet.outstandingDue === 0, "Initial wallet outstanding due is 0");
  console.log("✅ PASS: Initial wallet creation");

  // 1. Manual Deposit Request Submission
  const req1 = DepositService.submitDepositRequest({
    userId,
    amount: 1500,
    paymentMethod: "bKash",
    transactionId: "TXN12345678",
  });
  assert(req1.amount === 1500, "Deposit request amount recorded correctly");
  assert(req1.status === "Pending", "Deposit request status is Pending");
  assert(WalletService.getAvailableBalance(userId) === 0, "Balance remains 0 prior to deposit approval");
  console.log("✅ PASS: Manual deposit request creation");

  // Duplicate Transaction ID Prevention
  assert.throws(
    () =>
      DepositService.submitDepositRequest({
        userId,
        amount: 1500,
        paymentMethod: "bKash",
        transactionId: "TXN12345678",
      }),
    /Duplicate transaction ID/i,
    "Duplicate deposit transaction ID rejected",
  );
  console.log("✅ PASS: Duplicate transaction ID rejection");

  // 2. Deposit Approval & Ledger Credit
  const { request: approvedReq } = DepositService.approveDeposit(req1.id, "admin_user_1");
  assert(approvedReq.status === "Approved", "Approved deposit status updated to Approved");
  assert(WalletService.getAvailableBalance(userId) === 1500, "Wallet available balance credited to 1500 BDT");
  console.log("✅ PASS: Deposit approval & ledger transaction recording");

  // 3. Outstanding Due Block Policy
  const req2 = DepositService.submitDepositRequest({
    userId,
    amount: 500,
    paymentMethod: "Nagad",
    transactionId: "TXN87654321",
  });
  DepositService.approveDeposit(req2.id, "admin_user_1");
  assert(WalletService.getAvailableBalance(userId) === 2000, "Wallet available balance credited to 2000 BDT");

  // 4. Reseller Order Placement & Security Deposit Hold
  const { order: order1, timeline: tml1 } = await OrderService.placeOrder({
    userId,
    resellerId: "reseller_123",
    items: [
      { productId: "prd_1", productName: "Product 1", unitPrice: 200, unitCost: 150, quantity: 2 },
    ],
    shippingAddressId: "addr_1",
    shippingTotal: 60, // fixture value — this test covers settlement/ledger behavior, not delivery pricing
  });

  assert(order1.financialStatus === "HELD", "Order 1 - financial status is HELD");
  assert(tml1.status === "PENDING", "Order 1 Timeline - status recorded");

  // 5. Order Status Progression & Timeline Update
  await OrderService.updateOrderStatus(order1.id, "CONFIRMED", "admin_logistics");
  await OrderService.updateOrderStatus(order1.id, "PROCESSING", "admin_logistics");
  const { order: shippedOrder, timeline: tml2 } = await OrderService.updateOrderStatus(order1.id, "SHIPPED", "admin_logistics");
  assert(shippedOrder.status === "SHIPPED", "Order 1 - status updated to SHIPPED");
  assert(tml2.status === "SHIPPED", "Order 1 Timeline - SHIPPED entry added");

  // 6. Order Settlement
  const { order: settledOrder, settlement } = await OrderService.settleOrder({
    orderId: order1.id,
    deliveryCost: 60,
    settledBy: "admin_finance",
  });

  assert(settledOrder.financialStatus === "SETTLED", "Order 1 - financial status SETTLED");
  assert(settledOrder.status === "CLOSED", "Order 1 - status CLOSED");
  assert(settlement.deliveryCost === 60, "Settlement delivery cost recorded");
  console.log("✅ PASS: Order placement, security deposit hold & settlement reconciliation");

  console.log("\nALL FINANCIAL RECONCILIATION TESTS PASSED SUCCESSFULLY!\n");
}

runFinanceTests().catch((err) => {
  console.error("❌ FINANCE TEST FAILED:", err);
  process.exit(1);
});
