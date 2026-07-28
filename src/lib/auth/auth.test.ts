import assert from "node:assert";
import { hashPassword, verifyPassword } from "./passwords";
import {
  canApproveDeposits,
  canApproveWithdrawals,
  canManageProducts,
  canPlaceOrders,
  canViewWallet,
} from "./permissions";
import { AuthService } from "./AuthService";
import { WalletService } from "@/lib/finance/WalletService";

async function runAuthTests() {
  console.log("=== BITORON PHASE 1 AUTHENTICATION & RBAC TESTS ===");

  AuthService.clearAll();

  // 1. Password Hashing & Verification
  const password = "SecretPassword123";
  const hash = await hashPassword(password);
  assert(hash !== password, "Password hash is not plaintext");
  assert(await verifyPassword(password, hash), "Password verification succeeds with correct password");
  assert(!(await verifyPassword("WrongPassword", hash)), "Password verification fails with wrong password");
  console.log("✅ PASS: Password hashing & verification");

  // 2. Permission Evaluator Helpers
  const adminCtx = { id: "u_admin", role: "ADMIN" as const, status: "ACTIVE" as const };
  const approvedResellerCtx = {
    id: "u_reseller",
    role: "RESELLER" as const,
    status: "ACTIVE" as const,
    resellerStatus: "APPROVED" as const,
  };
  const pendingResellerCtx = {
    id: "u_pending",
    role: "RESELLER" as const,
    status: "ACTIVE" as const,
    resellerStatus: "PENDING" as const,
  };
  const customerCtx = { id: "u_customer", role: "CUSTOMER" as const, status: "ACTIVE" as const };

  assert(canManageProducts(adminCtx), "Admin can manage products");
  assert(!canManageProducts(approvedResellerCtx), "Reseller cannot manage products");
  assert(canApproveDeposits(adminCtx), "Admin can approve deposits");
  assert(!canApproveDeposits(approvedResellerCtx), "Reseller cannot approve deposits");
  assert(canApproveWithdrawals(adminCtx), "Admin can approve withdrawals");
  assert(canPlaceOrders(adminCtx) || canPlaceOrders(approvedResellerCtx), "Approved reseller can place orders");
  assert(!canPlaceOrders(pendingResellerCtx), "Pending reseller CANNOT place orders");
  assert(!canPlaceOrders(customerCtx), "Customer cannot place reseller orders");
  assert(canViewWallet(approvedResellerCtx), "Reseller can view wallet");
  console.log("✅ PASS: Role permission evaluators (RBAC)");

  // 3. Reseller Registration — Deferred Wallet Creation
  const { user, reseller } = await AuthService.registerReseller({
    name: "Tanvir Ahmad",
    phone: "01711223344",
    password: "Password123",
    storeName: "Tanvir Store",
    storeSlug: "tanvir-store",
  });

  assert(user.phone === "01711223344", "User phone registered");
  assert(reseller.status === "PENDING", "Reseller status is PENDING upon registration");
  assert(reseller.walletId === null, "Reseller wallet is NULL upon registration (deferred)");
  console.log("✅ PASS: Reseller registration - wallet deferred until admin approval");

  // 4. Validate Credentials
  const validatedUser = await AuthService.validateCredentials("01711223344", "Password123");
  assert(validatedUser !== null, "Validate credentials succeeds with correct phone & password");
  assert(validatedUser?.id === user.id, "Validated user ID matches");

  const invalidUser = await AuthService.validateCredentials("01711223344", "WrongPassword");
  assert(invalidUser === null, "Validate credentials returns null for wrong password");
  console.log("✅ PASS: Credential validation");

  // 5. Admin Reseller Approval — Wallet Created
  const { reseller: approvedReseller, wallet } = await AuthService.approveReseller(reseller.id, adminCtx.id);
  assert(approvedReseller.verificationStatus === "APPROVED", "Reseller status updated to APPROVED");
  assert(approvedReseller.walletId !== null, "Reseller walletId assigned upon admin approval");
  assert(wallet.availableBalance === 0, "Wallet initialized with 0 balance");
  assert(WalletService.getAvailableBalance(user.id) === 0, "Wallet accessible via WalletService");
  console.log("✅ PASS: Admin reseller approval - wallet created & initialized");

  // 6. User Suspension
  await AuthService.suspendUser(user.id, adminCtx.id);
  const suspendedUser = await AuthService.validateCredentials("01711223344", "Password123");
  assert(suspendedUser === null, "Suspended user cannot authenticate");
  console.log("✅ PASS: User suspension & session revocation");

  console.log("\nALL PHASE 1 AUTHENTICATION TESTS PASSED SUCCESSFULLY!\n");
}

runAuthTests().catch((err) => {
  console.error("❌ AUTH TEST FAILED:", err);
  process.exit(1);
});
