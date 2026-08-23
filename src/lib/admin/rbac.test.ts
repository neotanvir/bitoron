import assert from "node:assert";
import {
  canManageUser,
  hasAtLeast,
  highestRoleOf,
  isAdminRole,
  ROLE_RANK,
} from "./rbac";

/**
 * Pure unit regression tests for RBAC helper functions and hierarchy logic.
 */
export function runRbacUnitTests() {
  console.log("=== RBAC HIERARCHY & CAN_MANAGE_USER REGRESSION TESTS ===");

  // 1. highestRoleOf() Resolution
  assert.strictEqual(highestRoleOf(["ADMIN", "SUPER_ADMIN"]), "SUPER_ADMIN", "SUPER_ADMIN is highest");
  assert.strictEqual(highestRoleOf(["CUSTOMER", "RESELLER"]), "RESELLER", "RESELLER higher than CUSTOMER");
  assert.strictEqual(highestRoleOf(["MANAGER", "ADMIN"]), "ADMIN", "ADMIN higher than MANAGER");
  assert.strictEqual(highestRoleOf([]), null, "Empty array returns null");
  assert.strictEqual(highestRoleOf(["UNKNOWN_ROLE"]), null, "Unrecognized role returns null");
  console.log("  ✅ PASS: 1. highestRoleOf() resolution");

  // 2. hasAtLeast() & isAdminRole()
  assert.strictEqual(hasAtLeast("SUPER_ADMIN", "ADMIN"), true, "SUPER_ADMIN has at least ADMIN");
  assert.strictEqual(hasAtLeast("ADMIN", "SUPER_ADMIN"), false, "ADMIN does not have at least SUPER_ADMIN");
  assert.strictEqual(hasAtLeast("MANAGER", "MANAGER"), true, "MANAGER has at least MANAGER");
  assert.strictEqual(isAdminRole("SUPER_ADMIN"), true, "SUPER_ADMIN is admin role");
  assert.strictEqual(isAdminRole("ADMIN"), true, "ADMIN is admin role");
  assert.strictEqual(isAdminRole("MANAGER"), true, "MANAGER is admin role");
  assert.strictEqual(isAdminRole("RESELLER"), false, "RESELLER is not admin role");
  assert.strictEqual(isAdminRole("CUSTOMER"), false, "CUSTOMER is not admin role");
  console.log("  ✅ PASS: 2. hasAtLeast() and isAdminRole() checks");

  // 3. ROLE_RANK Hierarchy Monotonicity
  assert(ROLE_RANK.SUPER_ADMIN > ROLE_RANK.ADMIN, "SUPER_ADMIN rank > ADMIN rank");
  assert(ROLE_RANK.ADMIN > ROLE_RANK.MANAGER, "ADMIN rank > MANAGER rank");
  assert(ROLE_RANK.MANAGER > ROLE_RANK.RESELLER, "MANAGER rank > RESELLER rank");
  assert(ROLE_RANK.RESELLER > ROLE_RANK.CUSTOMER, "RESELLER rank > CUSTOMER rank");
  console.log("  ✅ PASS: 3. ROLE_RANK monotonicity");

  // 4. canManageUser Matrix — SUPER_ADMIN Caller (Full Authority)
  assert.strictEqual(canManageUser(["SUPER_ADMIN"], ["SUPER_ADMIN"]), true, "SUPER_ADMIN can manage SUPER_ADMIN");
  assert.strictEqual(canManageUser(["SUPER_ADMIN"], ["ADMIN"]), true, "SUPER_ADMIN can manage ADMIN");
  assert.strictEqual(canManageUser(["SUPER_ADMIN"], ["MANAGER"]), true, "SUPER_ADMIN can manage MANAGER");
  assert.strictEqual(canManageUser(["SUPER_ADMIN"], ["RESELLER"]), true, "SUPER_ADMIN can manage RESELLER");
  assert.strictEqual(canManageUser(["SUPER_ADMIN"], ["CUSTOMER"]), true, "SUPER_ADMIN can manage CUSTOMER");
  console.log("  ✅ PASS: 4. canManageUser matrix — SUPER_ADMIN caller");

  // 5. canManageUser Matrix — ADMIN Caller (BTR-040 Privileged Account Protection)
  assert.strictEqual(canManageUser(["ADMIN"], ["SUPER_ADMIN"]), false, "ADMIN CANNOT manage SUPER_ADMIN");
  assert.strictEqual(canManageUser(["ADMIN"], ["ADMIN"]), false, "ADMIN CANNOT manage ADMIN (BTR-040)");
  assert.strictEqual(canManageUser(["ADMIN"], ["MANAGER"]), false, "ADMIN CANNOT manage MANAGER (BTR-040)");
  assert.strictEqual(canManageUser(["ADMIN"], ["RESELLER"]), true, "ADMIN can manage RESELLER");
  assert.strictEqual(canManageUser(["ADMIN"], ["CUSTOMER"]), true, "ADMIN can manage CUSTOMER");
  assert.strictEqual(canManageUser(["ADMIN"], []), true, "ADMIN can manage user with no role");
  console.log("  ✅ PASS: 5. canManageUser matrix — ADMIN caller (BTR-040)");

  // 6. canManageUser Matrix — MANAGER Caller (Non-Admin Target Protection)
  assert.strictEqual(canManageUser(["MANAGER"], ["SUPER_ADMIN"]), false, "MANAGER CANNOT manage SUPER_ADMIN");
  assert.strictEqual(canManageUser(["MANAGER"], ["ADMIN"]), false, "MANAGER CANNOT manage ADMIN");
  assert.strictEqual(canManageUser(["MANAGER"], ["MANAGER"]), false, "MANAGER CANNOT manage MANAGER");
  assert.strictEqual(canManageUser(["MANAGER"], ["RESELLER"]), true, "MANAGER can manage RESELLER");
  assert.strictEqual(canManageUser(["MANAGER"], ["CUSTOMER"]), true, "MANAGER can manage CUSTOMER");
  assert.strictEqual(canManageUser(["MANAGER"], []), true, "MANAGER can manage user with no role");
  console.log("  ✅ PASS: 6. canManageUser matrix — MANAGER caller");

  // 7. canManageUser Matrix — RESELLER / CUSTOMER Callers (Zero Management Authority)
  assert.strictEqual(canManageUser(["RESELLER"], ["CUSTOMER"]), false, "RESELLER CANNOT manage CUSTOMER");
  assert.strictEqual(canManageUser(["RESELLER"], ["RESELLER"]), false, "RESELLER CANNOT manage RESELLER");
  assert.strictEqual(canManageUser(["CUSTOMER"], ["CUSTOMER"]), false, "CUSTOMER CANNOT manage CUSTOMER");
  assert.strictEqual(canManageUser([], ["CUSTOMER"]), false, "Caller with no role CANNOT manage user");
  console.log("  ✅ PASS: 7. canManageUser matrix — Non-admin callers");

  console.log("✅ ALL RBAC HIERARCHY REGRESSION TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runRbacUnitTests();
  } catch (err) {
    console.error("❌ RBAC TEST FAILED:", err);
    process.exit(1);
  }
}
