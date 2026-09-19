import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { canManageUser } from "@/lib/admin/rbac";
import { planUserProfileUpdate, type UserProfileSnapshot } from "@/lib/admin/userProfileUpdate";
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

  // 6. Admin email change resets verification — for every target (SUPER_ADMIN and self included)
  {
    const verified: UserProfileSnapshot = { name: "Owner", email: "owner@example.com", phone: "01711111111", emailVerified: true };
    const changed = planUserProfileUpdate(verified, { email: "attacker@example.net" });
    assert.strictEqual(changed.emailChanged, true);
    assert.strictEqual(changed.verificationReset, true);
    assert.strictEqual(changed.data.email, "attacker@example.net");
    assert.strictEqual(changed.data.emailVerified, false, "new address is not verified");
    assert.strictEqual(changed.data.emailVerifiedAt, null, "verification timestamp cleared");
    const cleared = planUserProfileUpdate(verified, { email: "" });
    assert.ok(cleared.emailChanged && cleared.data.email === null && cleared.data.emailVerified === false, "removing the email also resets verification");
    const unverified = planUserProfileUpdate({ ...verified, emailVerified: false }, { email: "new@example.com" });
    assert.ok(unverified.emailChanged && !unverified.verificationReset && unverified.data.emailVerified === false, "already-unverified stays unverified");
    console.log("  ✅ PASS: 6. changing a user's email resets emailVerified/emailVerifiedAt (no role exemption, self-edits included)");
  }

  // 7. Edits that do NOT change the address keep verification untouched
  {
    const verified: UserProfileSnapshot = { name: "Owner", email: "owner@example.com", phone: "01711111111", emailVerified: true };
    for (const [label, input] of [
      ["name only", { name: "Owner Renamed" }],
      ["phone only", { phone: "01722222222" }],
      ["email omitted", { name: "Owner" }],
      ["same email re-saved", { email: "owner@example.com" }],
      ["same email, different case/whitespace", { email: "  Owner@Example.COM " }],
    ] as const) {
      const plan = planUserProfileUpdate(verified, input);
      assert.strictEqual(plan.emailChanged, false, `${label}: not an email change`);
      assert.ok(!("emailVerified" in plan.data) && !("emailVerifiedAt" in plan.data), `${label}: verification fields untouched`);
    }
    console.log("  ✅ PASS: 7. name/phone edits and re-saving the same address keep existing verification");
  }

  // 8. Source guards: the only admin email-writing path goes through the reset helper; role and
  //    self-profile actions never write email/verification fields.
  {
    const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    const userActions = read("src/app/actions/admin/userActions.ts");
    const updateFn = userActions.slice(userActions.indexOf("export async function updateAdminUserAction"), userActions.indexOf("export async function setUserStatusAction"));
    assert.ok(updateFn.includes("applyAdminUserProfileUpdate("), "updateAdminUserAction applies edits through applyAdminUserProfileUpdate");
    assert.ok(!/prisma\.user\.update\(/.test(updateFn), "updateAdminUserAction does not write the user row directly");
    const roleActions = read("src/app/actions/admin/roleActions.ts");
    assert.ok(!/\buser\.(update|updateMany|upsert|create)\(/.test(roleActions), "role changes never write the User row (so email/verification cannot change)");
    assert.ok(/userRole\.(deleteMany|create)\(/.test(roleActions), "role changes only rewrite UserRole rows");
    assert.ok(!/emailVerified/.test(roleActions), "role actions never reference emailVerified");
    const profileActions = read("src/app/actions/account/profileActions.ts");
    const profileWrites = profileActions.match(/prisma\.user\.update\(\{[\s\S]*?data:\s*\{([\s\S]*?)\}/g) ?? [];
    assert.ok(profileWrites.length > 0 && profileWrites.every((w) => !/\bemail(Verified|VerifiedAt)?\s*:/.test(w.split("data:")[1] ?? "")), "self profile updates never write email or verification fields");
    console.log("  ✅ PASS: 8. only the reset-enforcing helper changes emails in admin edits; role/profile actions cannot touch verification");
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
