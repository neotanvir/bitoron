import assert from "node:assert";
import {
  createPhoneEmail,
  isPhoneEmail,
  normalizePhone,
  phoneError,
  requiredError,
} from "./validation";

/**
 * Pure simulation helper mirroring the databaseHooks.user.create.before logic
 * configured in betterAuth.ts.
 */
export function simulateUserCreateBeforeHook(user: {
  name?: string;
  phone?: string;
  email?: string;
}): { ok: true; data: { name: string; phone: string; email?: string } } | { ok: false; error: string } {
  const nameErr = requiredError(user.name || "", "Full name");
  if (nameErr) {
    return { ok: false, error: nameErr };
  }

  const rawPhone = typeof user.phone === "string" ? user.phone : "";
  const normalizedPhone = normalizePhone(rawPhone);
  const phoneErr = phoneError(normalizedPhone);
  if (phoneErr) {
    return { ok: false, error: phoneErr };
  }

  let email = user.email;
  if (isPhoneEmail(email)) {
    email = createPhoneEmail(normalizedPhone);
  }

  return {
    ok: true,
    data: {
      ...user,
      name: (user.name || "").trim(),
      phone: normalizedPhone,
      email,
    },
  };
}

export function runRegistrationValidationTests() {
  console.log("=== REGISTRATION SERVER-SIDE VALIDATION TESTS (M3) ===");

  // 1. Valid name + valid BD phone -> accepted
  {
    const res = simulateUserCreateBeforeHook({
      name: "Tanvir Ahmed",
      phone: "01712345678",
      email: "tanvir@example.com",
    });
    assert.strictEqual(res.ok, true);
    if (res.ok) {
      assert.strictEqual(res.data.name, "Tanvir Ahmed");
      assert.strictEqual(res.data.phone, "01712345678");
      assert.strictEqual(res.data.email, "tanvir@example.com");
    }
    console.log("  ✅ PASS: 1. valid name + valid BD phone accepted");
  }

  // 2. Phone normalization (+88017... -> 017...)
  {
    const res = simulateUserCreateBeforeHook({
      name: "Rahim Chowdhury",
      phone: "+8801712345678",
      email: "rahim@example.com",
    });
    assert.strictEqual(res.ok, true);
    if (res.ok) {
      assert.strictEqual(res.data.phone, "01712345678", "phone normalized to local leading 0 format");
    }
    console.log("  ✅ PASS: 2. phone normalization converts +88017... to 017...");
  }

  // 3. Blank / whitespace name rejection
  {
    const blankRes = simulateUserCreateBeforeHook({
      name: "   ",
      phone: "01712345678",
    });
    assert.strictEqual(blankRes.ok, false);
    if (!blankRes.ok) {
      assert.strictEqual(blankRes.error, "Full name is required.");
    }
    console.log("  ✅ PASS: 3. blank/whitespace name is rejected");
  }

  // 4. Invalid phone rejection (non-BD format, letters, short digits)
  {
    const badPhone1 = simulateUserCreateBeforeHook({ name: "User", phone: "12345" });
    assert.strictEqual(badPhone1.ok, false);
    if (!badPhone1.ok) {
      assert.match(badPhone1.error, /Enter a valid phone number/);
    }

    const badPhone2 = simulateUserCreateBeforeHook({ name: "User", phone: "abcdefghijk" });
    assert.strictEqual(badPhone2.ok, false);

    console.log("  ✅ PASS: 4. invalid phone numbers rejected");
  }

  // 5. Synthetic phone-email synchronization
  {
    const unnormalizedPhone = "+8801812345678";
    const initialSyntheticEmail = `${unnormalizedPhone}@phone.bitoron.bd`;

    const res = simulateUserCreateBeforeHook({
      name: "Phone Customer",
      phone: unnormalizedPhone,
      email: initialSyntheticEmail,
    });

    assert.strictEqual(res.ok, true);
    if (res.ok) {
      assert.strictEqual(res.data.phone, "01812345678");
      assert.strictEqual(
        res.data.email,
        "01812345678@phone.bitoron.bd",
        "synthetic email updated to match normalized phone",
      );
    }
    console.log("  ✅ PASS: 5. synthetic phone-email synchronized with normalized phone");
  }

  console.log("  Registration server-side validation: all tests passed.\n");
}
