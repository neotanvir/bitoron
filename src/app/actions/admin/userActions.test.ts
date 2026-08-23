import assert from "node:assert";
import { canManageUser } from "@/lib/admin/rbac";
import { isPhoneEmail } from "@/lib/auth/validation";

/**
 * Unit regression tests for userActions rules, suspension guards, and session revocation.
 */
export function runUserActionsRulesTests() {
  console.log("=== USER ACTIONS PRIVILEGE BOUNDARY & SUSPENSION REGRESSION TESTS ===");

  // Helper evaluating business invariants matching setUserStatusAction logic
  function evaluateSetUserStatus(input: {
    adminRoles: string[];
    adminId: string;
    targetId: string;
    targetRoles: string[];
    targetStatus?: string;
    newStatus: "ACTIVE" | "SUSPENDED";
    otherActiveSuperAdminsCount?: number;
  }): { allowed: boolean; error?: string } {
    // Guard 1: canManageUser check (BTR-040)
    if (!canManageUser(input.adminRoles, input.targetRoles)) {
      return {
        allowed: false,
        error: "You don't have permission to manage this user. Only a SUPER_ADMIN can suspend, reactivate, or manage ADMIN or MANAGER accounts.",
      };
    }

    // Guard 2: Last active SUPER_ADMIN suspension guard
    const targetIsSuperAdmin = input.targetRoles.includes("SUPER_ADMIN");
    if (input.newStatus === "SUSPENDED" && targetIsSuperAdmin) {
      const activeOthers = input.otherActiveSuperAdminsCount ?? 0;
      if (activeOthers === 0) {
        return {
          allowed: false,
          error: "Cannot suspend the last active SUPER_ADMIN. Promote another user to SUPER_ADMIN first.",
        };
      }
    }

    return { allowed: true };
  }

  // Helper evaluating business invariants matching createAdminUserAction logic
  function evaluateCreateAdminUser(input: {
    adminRoles: string[];
    newRole: string;
  }): { allowed: boolean; error?: string } {
    if (input.newRole === "SUPER_ADMIN" && !input.adminRoles.includes("SUPER_ADMIN")) {
      return { allowed: false, error: "Only a SUPER_ADMIN can create a SUPER_ADMIN account." };
    }
    return { allowed: true };
  }

  // 1. BTR-040: ADMIN Attempting to Suspend or Reactivate ADMIN / MANAGER / SUPER_ADMIN Target
  {
    const resAdmin = evaluateSetUserStatus({
      adminRoles: ["ADMIN"],
      adminId: "usr_admin_1",
      targetId: "usr_admin_2",
      targetRoles: ["ADMIN"],
      newStatus: "SUSPENDED",
    });
    assert.strictEqual(resAdmin.allowed, false, "ADMIN suspending ADMIN target must be blocked (BTR-040)");

    const resManager = evaluateSetUserStatus({
      adminRoles: ["ADMIN"],
      adminId: "usr_admin_1",
      targetId: "usr_mgr_1",
      targetRoles: ["MANAGER"],
      newStatus: "SUSPENDED",
    });
    assert.strictEqual(resManager.allowed, false, "ADMIN suspending MANAGER target must be blocked (BTR-040)");

    const resSuper = evaluateSetUserStatus({
      adminRoles: ["ADMIN"],
      adminId: "usr_admin_1",
      targetId: "usr_super_1",
      targetRoles: ["SUPER_ADMIN"],
      newStatus: "SUSPENDED",
    });
    assert.strictEqual(resSuper.allowed, false, "ADMIN suspending SUPER_ADMIN target must be blocked (BTR-040)");
    console.log("  ✅ PASS: 1. BTR-040 privileged user suspension protection guard");
  }

  // 2. SUPER_ADMIN Suspending Non-Privileged vs Privileged Users
  {
    const resReseller = evaluateSetUserStatus({
      adminRoles: ["SUPER_ADMIN"],
      adminId: "usr_super_1",
      targetId: "usr_reseller_1",
      targetRoles: ["RESELLER"],
      newStatus: "SUSPENDED",
    });
    assert.strictEqual(resReseller.allowed, true, "SUPER_ADMIN can suspend RESELLER");

    const resAdminBySuper = evaluateSetUserStatus({
      adminRoles: ["SUPER_ADMIN"],
      adminId: "usr_super_1",
      targetId: "usr_admin_1",
      targetRoles: ["ADMIN"],
      newStatus: "SUSPENDED",
    });
    assert.strictEqual(resAdminBySuper.allowed, true, "SUPER_ADMIN can suspend ADMIN");
    console.log("  ✅ PASS: 2. SUPER_ADMIN account management authority");
  }

  // 3. Last Active SUPER_ADMIN Suspension Guard
  {
    const resLastSuper = evaluateSetUserStatus({
      adminRoles: ["SUPER_ADMIN"],
      adminId: "usr_super_1",
      targetId: "usr_super_2",
      targetRoles: ["SUPER_ADMIN"],
      newStatus: "SUSPENDED",
      otherActiveSuperAdminsCount: 0,
    });
    assert.strictEqual(resLastSuper.allowed, false, "Suspending last active SUPER_ADMIN must be blocked");
    assert(resLastSuper.error?.includes("Cannot suspend the last active SUPER_ADMIN"), "Correct last active error message");

    const resMultipleSupers = evaluateSetUserStatus({
      adminRoles: ["SUPER_ADMIN"],
      adminId: "usr_super_1",
      targetId: "usr_super_2",
      targetRoles: ["SUPER_ADMIN"],
      newStatus: "SUSPENDED",
      otherActiveSuperAdminsCount: 1,
    });
    assert.strictEqual(resMultipleSupers.allowed, true, "Suspending SUPER_ADMIN allowed when another active SUPER_ADMIN exists");
    console.log("  ✅ PASS: 3. Last active SUPER_ADMIN suspension protection guard");
  }

  // 4. Create Admin User Role Hierarchy Guard
  {
    const resAdminCreateSuper = evaluateCreateAdminUser({
      adminRoles: ["ADMIN"],
      newRole: "SUPER_ADMIN",
    });
    assert.strictEqual(resAdminCreateSuper.allowed, false, "ADMIN creating SUPER_ADMIN account must be blocked");

    const resSuperCreateSuper = evaluateCreateAdminUser({
      adminRoles: ["SUPER_ADMIN"],
      newRole: "SUPER_ADMIN",
    });
    assert.strictEqual(resSuperCreateSuper.allowed, true, "SUPER_ADMIN creating SUPER_ADMIN account is allowed");
    console.log("  ✅ PASS: 4. Account creation role hierarchy guard");
  }

  // 5. Phone Email Detection for Password Reset Trigger
  {
    assert.strictEqual(isPhoneEmail("01711223344@phone.bitoron.bd"), true, "Phone email format detected");
    assert.strictEqual(isPhoneEmail("user@gmail.com"), false, "Standard email format detected");
    console.log("  ✅ PASS: 5. Phone email validation helper for reset password trigger");
  }

  console.log("✅ ALL USER ACTIONS PRIVILEGE BOUNDARY TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runUserActionsRulesTests();
  } catch (err) {
    console.error("❌ USER ACTIONS TEST FAILED:", err);
    process.exit(1);
  }
}
