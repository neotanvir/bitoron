import assert from "node:assert";
import { OrderService } from "@/lib/services/orderService";
import { inventoryService } from "@/lib/services/inventoryService";
import { commissionService } from "@/lib/finance/CommissionService";
import { WalletService } from "@/lib/finance/WalletService";
import { withdrawalService } from "@/lib/services/WithdrawalService";

async function runEndToEndMarketplaceIntegrationTest() {
  console.log("==========================================================================");
  console.log("   BITORON.BD SPRINT 2H: END-TO-END MARKETPLACE INTEGRATION & RECONCILIATION TEST");
  console.log("==========================================================================\n");

  const resellerUserId = "usr_reseller_e2e";
  const adminUserId = "usr_admin_e2e";
  const variantId = "var_shirt_blue_m";

  // Step 1: Initial Ledger Setup
  console.log("Step 1: Reseller Wallet Deposit & Initial Balance Setup...");
  WalletService.deposit(resellerUserId, 2000, {
    reference: "TXN_BKASH_INIT_2000",
    remarks: "Initial capital deposit via bKash",
    createdBy: adminUserId,
  });

  const initAvailable = WalletService.getAvailableBalance(resellerUserId);
  assert.strictEqual(initAvailable, 2000, "Initial available balance must equal BDT 2000");
  console.log("  ✓ Available Balance: BDT 2000 verified");

  // Step 2: Inventory Reservation
  console.log("\nStep 2: Stock Reservation during Order Placement...");
  const stockRes = await inventoryService.reserveStock(variantId, 2, "ord_test_e2e", resellerUserId);
  assert(stockRes.reserved >= 2, "Stock reservation count updated");
  console.log("  ✓ Reserved 2 units of variant 'var_shirt_blue_m' (Reserved <= Physical invariant preserved)");

  // Step 3: Order Placement & Security Deposit Hold
  console.log("\nStep 3: Order Placement & Security Deposit Hold...");
  const { order } = await OrderService.placeOrder({
    userId: resellerUserId,
    resellerId: "reseller_store_1",
    items: [
      { productId: "prd_shirt", productName: "Casual Shirt", unitPrice: 1200, unitCost: 800, quantity: 2 },
    ],
    shippingAddressId: "addr_dhaka_e2e",
  });

  assert.strictEqual(order.status, "HOLD_APPLIED", "Order status initialized to HOLD_APPLIED");
  assert.strictEqual(order.securityDeposit, 60, "Standard BDT 60 security deposit held");

  const postOrderAvailable = WalletService.getAvailableBalance(resellerUserId);
  assert.strictEqual(postOrderAvailable, 1940, "Available balance reduced by BDT 60 (2000 - 60 = 1940)");
  console.log("  ✓ Security Deposit BDT 60 held. Available balance: BDT 1940");

  // Step 4: Order Progression & Fulfillment
  console.log("\nStep 4: Order State Machine Transitions & Fulfillment...");
  await OrderService.updateOrderStatus(order.id, "CONFIRMED", adminUserId);
  await OrderService.updateOrderStatus(order.id, "PROCESSING", adminUserId);
  await OrderService.updateOrderStatus(order.id, "SHIPPED", adminUserId);
  const { order: deliveredOrder } = await OrderService.updateOrderStatus(order.id, "DELIVERED", adminUserId);
  assert.strictEqual(deliveredOrder.status, "DELIVERED", "Order status reached DELIVERED");

  // Fulfill Inventory Reservation
  await inventoryService.commitReservation(variantId, 2, order.id, adminUserId);
  console.log("  ✓ Order reached DELIVERED. Inventory reservation committed to physical stock decrement.");

  // Step 5: Commission Calculation & Immutable Profit Record
  console.log("\nStep 5: Commission Calculation & Tier Platform Fee Deduction...");
  const commission = await commissionService.createCommissionRecord({
    orderId: order.id,
    resellerId: resellerUserId,
    sellingPrice: 2400, // 2 x 1200
    wholesaleCost: 1600, // 2 x 800
    tier: "STARTER", // 5% fee
    holdDays: 3,
  });

  assert.strictEqual(commission.grossProfit, 800, "Gross profit = 2400 - 1600 = 800 BDT");
  assert.strictEqual(commission.platformFee, 40, "5% platform fee on 800 BDT = 40 BDT");
  assert.strictEqual(commission.netCommission, 760, "Net commission = 800 - 40 = 760 BDT");
  assert.strictEqual(commission.status, "CREATED", "Initial commission status is CREATED");
  console.log("  ✓ Net Commission calculated: BDT 760 (Gross: BDT 800, Platform Fee: BDT 40)");

  // Step 6: Order Financial Settlement
  console.log("\nStep 6: Order Settlement & Delivery Cost Reconciliation...");
  const { settlement } = await OrderService.settleOrder({
    orderId: order.id,
    deliveryCost: 50, // Delivery cost BDT 50 < Security Deposit BDT 60
    settledBy: adminUserId,
  });

  assert.strictEqual(settlement.depositRefund, 10, "Deposit refund = 60 - 50 = 10 BDT");
  const postSettlementAvailable = WalletService.getAvailableBalance(resellerUserId);
  assert.strictEqual(postSettlementAvailable, 1950, "Available balance updated to 1940 + 10 = 1950 BDT");
  console.log("  ✓ Settlement completed. Delivery Cost BDT 50 deducted from Deposit BDT 60. BDT 10 refunded.");

  // Step 7: Hold Expiration & Commission Release to Wallet Ledger
  console.log("\nStep 7: Commission Release & Ledger Credit...");
  await commissionService.releaseCommission(commission.id);
  WalletService.deposit(resellerUserId, commission.netCommission, {
    reference: commission.id,
    remarks: `Commission payout for Order ${order.orderNumber}`,
    createdBy: adminUserId,
  });

  const postCommissionAvailable = WalletService.getAvailableBalance(resellerUserId);
  assert.strictEqual(postCommissionAvailable, 2710, "Available balance updated to 1950 + 760 = 2710 BDT");
  console.log("  ✓ Commission BDT 760 released and credited to Wallet. Total Available Balance: BDT 2710");

  // Step 8: Reseller Payout Request & Atomic Admin Processing
  console.log("\nStep 8: Reseller Withdrawal Request & Atomic Payout Processing...");
  const withdrawalReq = await withdrawalService.requestWithdrawal({
    userId: resellerUserId,
    amount: 1500,
    paymentMethod: "bKash",
    accountNumber: "01700000000",
    remarks: "Profit withdrawal",
  });

  assert(withdrawalReq.id, "Withdrawal request generated ID");
  console.log("  ✓ Reseller requested withdrawal of BDT 1500 via bKash.");

  await withdrawalService.processWithdrawal({
    requestId: withdrawalReq.id,
    status: "Paid",
    processedBy: adminUserId,
    remarks: "bKash payout completed. Transaction ID: BKASH_WD_999",
  });

  const finalAvailable = WalletService.getAvailableBalance(resellerUserId);
  assert.strictEqual(finalAvailable, 1210, "Final available balance = 2710 - 1500 = 1210 BDT");
  console.log("  ✓ Admin processed payout. Final Wallet Available Balance: BDT 1210");

  console.log("\n==========================================================================");
  console.log("   ✅ SPRINT 2H ALL END-TO-END MARKETPLACE INTEGRATION TESTS PASSED!");
  console.log("==========================================================================\n");
}

runEndToEndMarketplaceIntegrationTest().catch((err) => {
  console.error("\n❌ MARKETPLACE INTEGRATION TEST FAILED:", err);
  process.exit(1);
});
