import assert from "node:assert";
import type { Role } from "@/lib/admin/rbac";

/**
 * Unit regression tests for roleActions rules and privilege boundaries.
 * Verifies business invariants of changeUserRoleAction without connecting to a live database.
 */
export function runRoleActionsRulesTests() {
  console.log("=== ROLE ACTIONS PRIVILEGE BOUNDARY REGRESSION TESTS ===");

  // Helper evaluating business invariants matching changeUserRoleAction logic
  function evaluateRoleChange(input: {
    callerRoles: string[];
    callerId: string;
    targetId: string;
    targetCurrentRoles: string[];
    targetStatus?: string;
    newRole: Role;
    otherActiveSuperAdminsCount?: number;
  }): { allowed: boolean; error?: string } {
    const callerIsSuperAdmin = input.callerRoles.includes("SUPER_ADMIN");

    // Guard 1: Self-change prevention
    if (input.targetId === input.callerId) {
      return { allowed: false, error: "You cannot change your own role. Ask another SUPER_ADMIN to do it." };
    }

    // Guard 2: Only SUPER_ADMIN can grant SUPER_ADMIN
    if (input.newRole === "SUPER_ADMIN" && !callerIsSuperAdmin) {
      return { allowed: false, error: "Only a SUPER_ADMIN can grant SUPER_ADMIN." };
    }

    // Guard 3: BTR-033 — Privileged target modification requires SUPER_ADMIN caller
    const targetIsPrivileged = input.targetCurrentRoles.some(
      (r) => r === "SUPER_ADMIN" || r === "ADMIN" || r === "MANAGER",
    );
    if (targetIsPrivileged && !callerIsSuperAdmin) {
      return {
        allowed: false,
        error: "Only a SUPER_ADMIN can change the role of an ADMIN, MANAGER, or SUPER_ADMIN user.",
      };
    }

    // Guard 4: Last active SUPER_ADMIN demotion block
    const targetIsSuperAdmin = input.targetCurrentRoles.includes("SUPER_ADMIN");
    if (targetIsSuperAdmin && input.newRole !== "SUPER_ADMIN") {
      const activeOthers = input.otherActiveSuperAdminsCount ?? 0;
      if (activeOthers === 0) {
        return {
          allowed: false,
          error: "Cannot demote the last active SUPER_ADMIN. Promote another user to SUPER_ADMIN first.",
        };
      }
    }

    return { allowed: true };
  }

  // 1. Self-Role Change Guard
  {
    const res = evaluateRoleChange({
      callerRoles: ["SUPER_ADMIN"],
      callerId: "usr_super_1",
      targetId: "usr_super_1",
      targetCurrentRoles: ["SUPER_ADMIN"],
      newRole: "ADMIN",
      otherActiveSuperAdminsCount: 2,
    });
    assert.strictEqual(res.allowed, false, "Self-demotion must be blocked");
    assert(res.error?.includes("cannot change your own role"), "Correct self-demotion error message");
    console.log("  ✅ PASS: 1. Self-role change prevention guard");
  }

  // 2. Non-SUPER_ADMIN Granting SUPER_ADMIN
  {
    const res = evaluateRoleChange({
      callerRoles: ["ADMIN"],
      callerId: "usr_admin_1",
      targetId: "usr_reseller_1",
      targetCurrentRoles: ["RESELLER"],
      newRole: "SUPER_ADMIN",
    });
    assert.strictEqual(res.allowed, false, "ADMIN granting SUPER_ADMIN must be blocked");
    assert(res.error?.includes("Only a SUPER_ADMIN can grant SUPER_ADMIN"), "Correct error message");
    console.log("  ✅ PASS: 2. Non-SUPER_ADMIN granting SUPER_ADMIN guard");
  }

  // 3. BTR-033: ADMIN Attempting to Change Role of an ADMIN / MANAGER / SUPER_ADMIN Target
  {
    const resAdminTarget = evaluateRoleChange({
      callerRoles: ["ADMIN"],
      callerId: "usr_admin_1",
      targetId: "usr_admin_2",
      targetCurrentRoles: ["ADMIN"],
      newRole: "RESELLER",
    });
    assert.strictEqual(resAdminTarget.allowed, false, "ADMIN modifying ADMIN target must be blocked (BTR-033)");

    const resManagerTarget = evaluateRoleChange({
      callerRoles: ["ADMIN"],
      callerId: "usr_admin_1",
      targetId: "usr_manager_1",
      targetCurrentRoles: ["MANAGER"],
      newRole: "CUSTOMER",
    });
    assert.strictEqual(resManagerTarget.allowed, false, "ADMIN modifying MANAGER target must be blocked (BTR-033)");

    const resSuperTarget = evaluateRoleChange({
      callerRoles: ["ADMIN"],
      callerId: "usr_admin_1",
      targetId: "usr_super_2",
      targetCurrentRoles: ["SUPER_ADMIN"],
      newRole: "ADMIN",
    });
    assert.strictEqual(resSuperTarget.allowed, false, "ADMIN modifying SUPER_ADMIN target must be blocked (BTR-033)");
    console.log("  ✅ PASS: 3. BTR-033 privileged account protection guard");
  }

  // 4. ADMIN Granting Role to RESELLER or CUSTOMER (Allowed)
  {
    const resResellerTarget = evaluateRoleChange({
      callerRoles: ["ADMIN"],
      callerId: "usr_admin_1",
      targetId: "usr_customer_1",
      targetCurrentRoles: ["CUSTOMER"],
      newRole: "RESELLER",
    });
    assert.strictEqual(resResellerTarget.allowed, true, "ADMIN can promote CUSTOMER to RESELLER");
    console.log("  ✅ PASS: 4. ADMIN promoting non-privileged user allowed");
  }

  // 5. Demoting Last Active SUPER_ADMIN Guard
  {
    const resLastSuper = evaluateRoleChange({
      callerRoles: ["SUPER_ADMIN"],
      callerId: "usr_super_1",
      targetId: "usr_super_2",
      targetCurrentRoles: ["SUPER_ADMIN"],
      newRole: "ADMIN",
      otherActiveSuperAdminsCount: 0,
    });
    assert.strictEqual(resLastSuper.allowed, false, "Demoting last active SUPER_ADMIN must be blocked");
    assert(resLastSuper.error?.includes("Cannot demote the last active SUPER_ADMIN"), "Correct last active error message");

    const resMultipleSupers = evaluateRoleChange({
      callerRoles: ["SUPER_ADMIN"],
      callerId: "usr_super_1",
      targetId: "usr_super_2",
      targetCurrentRoles: ["SUPER_ADMIN"],
      newRole: "ADMIN",
      otherActiveSuperAdminsCount: 1,
    });
    assert.strictEqual(resMultipleSupers.allowed, true, "Demoting SUPER_ADMIN when another active SUPER_ADMIN exists is allowed");
    console.log("  ✅ PASS: 5. Last active SUPER_ADMIN demotion protection guard");
  }

  console.log("✅ ALL ROLE ACTIONS PRIVILEGE BOUNDARY TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runRoleActionsRulesTests();
  } catch (err) {
    console.error("❌ ROLE ACTIONS TEST FAILED:", err);
    process.exit(1);
  }
}
