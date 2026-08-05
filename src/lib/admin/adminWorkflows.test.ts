import assert from "node:assert";
import { AuthService } from "@/lib/auth/AuthService";
import { WalletService } from "@/lib/finance/WalletService";
import { DepositService } from "@/lib/services/DepositService";
import { OrderService } from "@/lib/services/orderService";

async function runAdminWorkflowTests() {
  console.log("=== BITORON PHASE 2 & 3 ADMIN WORKFLOW & FINANCIAL RECONCILIATION TESTS ===");

  AuthService.clearAll();
  DepositService.clearAll();
  OrderService.clearAll();

  const adminId = "usr_admin";

  // 1. Full Reseller Onboarding & Approval Lifecycle
  const { user, reseller } = await AuthService.registerReseller({
    name: "Rahim Store Owner",
    phone: "01811223344",
    password: "Password123",
    storeName: "Rahim Fashion Store",
    storeSlug: "rahim-fashion",
  });

  assert(reseller.verificationStatus === "PENDING", "Newly registered reseller status is PENDING");
  assert(reseller.walletId === null, "Newly registered reseller has no wallet assigned");

  // Admin Approves Reseller
  const { reseller: approvedReseller, wallet } = await AuthService.approveReseller(reseller.id, adminId);
  assert(approvedReseller.verificationStatus === "APPROVED", "Reseller verification status updated to APPROVED");
  assert(approvedReseller.walletId === wallet.id, "Wallet linked to reseller upon admin approval");
  assert(wallet.availableBalance === 0, "Wallet initialized with 0 available balance");
  console.log("✅ PASS: Reseller registration, verification & wallet initialization");

  // 2. Deposit Request Submission & Approval Lifecycle
  const depositReq = DepositService.submitDepositRequest({
    userId: user.id,
    amount: 1000,
    paymentMethod: "bKash",
    transactionId: "TXN_BKASH_998877",
  });

  assert(depositReq.status === "Pending", "Deposit request initially Pending");
  assert(WalletService.getAvailableBalance(user.id) === 0, "Available balance unaffected prior to approval");

  // Admin Approves Deposit
  const { request: approvedDepReq } = DepositService.approveDeposit(depositReq.id, adminId);
  assert(approvedDepReq.status === "Approved", "Approved deposit status updated to Approved");
  assert(WalletService.getAvailableBalance(user.id) === 1000, "Available balance verified via WalletService");
  console.log("✅ PASS: Deposit request submission & admin approval ledger credit");

  // 3. Reseller Order Placement & Security Deposit Hold
  const { order } = await OrderService.placeOrder({
    userId: user.id,
    resellerId: reseller.id,
    items: [
      { productId: "prd_1", productName: "Premium Shirt", unitPrice: 500, unitCost: 350, quantity: 2 },
    ],
    shippingAddressId: "addr_dhaka_1",
    shippingTotal: 60, // fixture value — this test covers wallet/deposit behavior, not delivery pricing
  });

  assert(order.status === "HOLD_APPLIED", "Order placed with HOLD_APPLIED status");
  assert(order.securityDeposit === 60, "Standard 60 BDT security deposit held for order");
  assert(WalletService.getAvailableBalance(user.id) === 940, "Available balance reduced from 1000 to 940 BDT");

  // 4. Order State Machine Transition Testing
  await assert.rejects(
    async () => OrderService.updateOrderStatus(order.id, "DELIVERED", adminId),
    /Invalid order status transition/i,
    "Order state machine rejects invalid status jump",
  );

  await OrderService.updateOrderStatus(order.id, "CONFIRMED", adminId);
  await OrderService.updateOrderStatus(order.id, "PROCESSING", adminId);
  await OrderService.updateOrderStatus(order.id, "SHIPPED", adminId);
  const { order: deliveredOrder } = await OrderService.updateOrderStatus(order.id, "DELIVERED", adminId);
  assert(deliveredOrder.status === "DELIVERED", "Order successfully reached DELIVERED status");

  // Order Settlement
  const { order: settledOrder, settlement } = await OrderService.settleOrder({
    orderId: order.id,
    deliveryCost: 80,
    settledBy: adminId,
  });

  assert(settledOrder.status === "CLOSED", "Settled order closed");
  assert(settlement.deliveryCost === 80, "Delivery cost recorded as 80 BDT");
  assert(settlement.outstandingDueIncurred === 20, "20 BDT outstanding due incurred (80 delivery - 60 deposit)");

  console.log("\nALL ADMIN WORKFLOW & FINANCIAL RECONCILIATION TESTS PASSED SUCCESSFULLY!\n");
}

runAdminWorkflowTests().catch((err) => {
  console.error("❌ ADMIN WORKFLOW TEST FAILED:", err);
  process.exit(1);
});
