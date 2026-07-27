import assert from "node:assert";
import { AuthService } from "@/lib/auth/AuthService";
import { DepositService } from "@/lib/services/DepositService";
import { WalletService } from "@/lib/finance/WalletService";
import { OrderService } from "@/lib/services/OrderService";
import { AuditLogService } from "@/lib/services/AuditLogService";

async function runAdminWorkflowTests() {
  console.log("=== BITORON PHASE 2 ADMIN WORKFLOWS & GOVERNANCE TESTS ===");

  AuthService.clearAll();
  DepositService.clearAll();
  OrderService.clearAll();
  AuditLogService.clearAll();

  const adminId = "admin_super";

  // 1. Reseller Approval & Audit Log Generation
  const { user, reseller } = await AuthService.registerReseller({
    name: "Admin Workflows Reseller",
    phone: "01800112233",
    password: "Password123!",
    storeName: "Workflow Store",
    storeSlug: "workflow-store",
  });

  assert(reseller.status === "PENDING", "Reseller starts in PENDING status");
  assert(reseller.walletId === null, "Wallet is NULL prior to admin approval");

  const { reseller: approvedReseller, wallet } = await AuthService.approveReseller(reseller.id, adminId);
  assert(approvedReseller.verificationStatus === "APPROVED", "Reseller verificationStatus is APPROVED");
  assert(approvedReseller.walletId !== null && wallet.id !== undefined, "Wallet ID assigned");

  const resellerAuditLogs = await AuditLogService.getLogs({ targetType: "Reseller", targetId: reseller.id });
  assert(resellerAuditLogs.length === 1, "Audit log recorded for reseller approval");
  assert(resellerAuditLogs[0].action === "RESELLER_APPROVED", "Audit log action matches RESELLER_APPROVED");
  console.log("✅ PASS: Reseller approval & AuditLog generation");

  // 2. Deposit Approval & Idempotency Protection
  WalletService.deposit(user.id, 1000, { remarks: "Initial seed deposit" });
  assert(WalletService.getAvailableBalance(user.id) === 1000, "Wallet seeded with 1000 BDT");

  const depositReq = DepositService.submitDepositRequest({
    userId: user.id,
    amount: 500,
    paymentMethod: "bKash",
    transactionId: "TX100200300",
    remarks: "Top-up via bKash",
  });

  assert(depositReq.status === "Pending", "Deposit request submitted as Pending");

  const { request: approvedDeposit } = DepositService.approveDeposit(depositReq.id, adminId);
  assert(approvedDeposit.status === "Approved", "Deposit request status updated to Approved");
  assert(WalletService.getAvailableBalance(user.id) === 1500, "Wallet credited to 1500 BDT");

  const depositAuditLogs = await AuditLogService.getLogs({ targetType: "DepositRequest", targetId: depositReq.id });
  assert(depositAuditLogs.length === 1, "Audit log recorded for deposit approval");
  assert(depositAuditLogs[0].action === "DEPOSIT_APPROVED", "Audit log action matches DEPOSIT_APPROVED");

  // Verify Idempotency Protection
  assert.throws(
    () => DepositService.approveDeposit(depositReq.id, adminId),
    /already approved/i,
    "Idempotency check prevents double-crediting on repeated approval",
  );
  assert(WalletService.getAvailableBalance(user.id) === 1500, "Wallet balance remains 1500 BDT (not double credited)");
  console.log("✅ PASS: Deposit approval & idempotency protection");

  // 3. Withdrawal Processing & Idempotency Protection
  const withdrawalReq = WalletService.withdrawal({
    userId: user.id,
    amount: 500,
    paymentMethod: "bKash",
    accountNumber: "01800112233",
    remarks: "Withdrawal test",
  });

  assert(withdrawalReq.status === "Pending", "Withdrawal request created as Pending");
  assert(WalletService.getAvailableBalance(user.id) === 1500, "Wallet available balance untouched while Pending");

  // Progress status to Processing
  const processingRes = WalletService.processWithdrawalRequest(withdrawalReq.id, "Approved", { processedBy: adminId });
  assert(processingRes.request.status === "Approved", "Withdrawal status updated to Approved");

  // Process Payout (Paid)
  const paidRes = WalletService.processWithdrawalRequest(withdrawalReq.id, "Paid", { processedBy: adminId });
  assert(paidRes.request.status === "Paid", "Withdrawal status updated to Paid");
  assert(WalletService.getAvailableBalance(user.id) === 1000, "Wallet available balance deducted to 1000 BDT upon Payout");

  // Verify Idempotency Protection
  assert.throws(
    () => WalletService.processWithdrawalRequest(withdrawalReq.id, "Paid", { processedBy: adminId }),
    /already been paid/i,
    "Idempotency check prevents double-payout on repeated call",
  );
  assert(WalletService.getAvailableBalance(user.id) === 1000, "Wallet balance remains 1000 BDT");
  console.log("✅ PASS: Withdrawal request lifecycle & idempotency protection");

  // 4. Order State Machine Validation & Settlement
  const { order } = OrderService.placeOrder({
    userId: user.id,
    resellerId: reseller.id,
    items: [{ productId: "p_101", productName: "Smart Watch", unitPrice: 1500, unitCost: 1000, quantity: 1 }],
    shippingAddressId: "addr_1",
  });

  assert(order.status === "HOLD_APPLIED", "Placed order status is HOLD_APPLIED");
  assert(WalletService.getAvailableBalance(user.id) === 800, "200 BDT security deposit held (1000 -> 800)");

  // Attempt Invalid Transition (HOLD_APPLIED -> DELIVERED)
  assert.throws(
    () => OrderService.updateOrderStatus(order.id, "DELIVERED", adminId),
    /Invalid order status transition/i,
    "Order state machine rejects invalid status jump",
  );

  // Execute Valid Transitions: HOLD_APPLIED -> CONFIRMED -> PROCESSING -> PACKED -> SHIPPED -> DELIVERED
  OrderService.updateOrderStatus(order.id, "CONFIRMED", adminId);
  OrderService.updateOrderStatus(order.id, "PROCESSING", adminId);
  OrderService.updateOrderStatus(order.id, "PACKED", adminId);
  OrderService.updateOrderStatus(order.id, "SHIPPED", adminId);
  const { order: deliveredOrder } = OrderService.updateOrderStatus(order.id, "DELIVERED", adminId);
  assert(deliveredOrder.status === "DELIVERED", "Order successfully reached DELIVERED status");

  // Order Settlement
  const { order: settledOrder, settlement } = OrderService.settleOrder({
    orderId: order.id,
    deliveryCost: 80,
    settledBy: adminId,
  });

  assert(settledOrder.financialStatus === "Settled", "Order financialStatus updated to Settled");
  assert(settledOrder.status === "CLOSED", "Order status updated to CLOSED");
  assert(settlement.depositRefund === 120, "Deposit refund BDT 120 (200 - 80)");
  assert(WalletService.getAvailableBalance(user.id) === 920, "Wallet credited with BDT 120 deposit refund (800 + 120 = 920)");

  const orderAuditLogs = await AuditLogService.getLogs({ targetType: "Order", targetId: order.id });
  assert(orderAuditLogs.length > 0, "Audit logs recorded for order state transitions and settlement");
  console.log("✅ PASS: Order state machine validation & settlement");

  console.log("\nALL PHASE 2 ADMIN WORKFLOW TESTS PASSED SUCCESSFULLY!\n");
}

runAdminWorkflowTests().catch((err) => {
  console.error("❌ ADMIN WORKFLOW TEST FAILED:", err);
  process.exit(1);
});
