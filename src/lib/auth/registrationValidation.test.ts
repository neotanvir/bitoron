import assert from "node:assert";
import {
  createPhoneEmail,
  isPhoneEmail,
  mapSignUpErrorMessage,
  normalizePhone,
  phoneError,
  requiredError,
  validateRegister,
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

  // 6. Email is OPTIONAL for customer registration (default mode): a blank
  // email passes client-side validation; the sentinel is derived later.
  {
    const res = validateRegister({
      name: "Phone Only",
      email: "",
      phone: "01712345678",
      password: "Password!123",
      confirmPassword: "Password!123",
      acceptTerms: true,
    });
    assert.strictEqual(res.email, undefined, "blank email must be accepted in optional mode");
    console.log("  ✅ PASS: 6. blank email accepted when email is optional (customer default)");
  }

  // 7. The requireEmail option still enforces a mandatory email when asked.
  {
    const res = validateRegister(
      {
        name: "Email Required",
        email: "   ",
        phone: "01712345678",
        password: "Password!123",
        confirmPassword: "Password!123",
        acceptTerms: true,
      },
      { requireEmail: true },
    );
    assert.strictEqual(res.email, "Email is required.");
    console.log("  ✅ PASS: 7. requireEmail=true keeps rejecting a blank email");
  }

  // 8. Sign-up error mapping — the historical "Failed to create user" bug.
  // Better Auth collapses a duplicate-phone P2002 into that generic message;
  // the mapper must turn it (and the recognizable duplicate variants) into
  // actionable text, and must never leak the generic message raw.
  {
    const phoneMsg = "This phone number is already registered. Please login or use another number.";
    const emailMsg = "This email is already registered. Please login or use another email.";

    assert.strictEqual(mapSignUpErrorMessage("Unique constraint failed on the fields: (`phone`)", false), phoneMsg);
    assert.strictEqual(mapSignUpErrorMessage("user_phone_key", false), phoneMsg);
    assert.strictEqual(mapSignUpErrorMessage("Invalid email or password", false), emailMsg);
    assert.strictEqual(mapSignUpErrorMessage("User already exists", true), emailMsg);
    assert.strictEqual(mapSignUpErrorMessage("User already exists", false), phoneMsg);

    // The historical generic message (pre-flight conflict check missed it)
    const noEmail = mapSignUpErrorMessage("Failed to create user", false);
    assert.ok(!/failed to create user/i.test(noEmail), "the generic message must not leak to the user");
    assert.match(noEmail, /phone number may already be registered/i);
    const withEmail = mapSignUpErrorMessage("Failed to create user", true);
    assert.match(withEmail, /email may already be registered/i);

    // Unknown messages: shown raw only when explicitly allowed (res.error branch)
    assert.strictEqual(
      mapSignUpErrorMessage("Password must be at least 8 characters", false, { passthroughRaw: true }),
      "Password must be at least 8 characters",
    );
    assert.strictEqual(mapSignUpErrorMessage(undefined, false), "Failed to create account. Please try again.");
    console.log("  ✅ PASS: 8. sign-up error mapper handles all duplicate variants + the generic historical message");
  }

  console.log("  Registration server-side validation: all tests passed.\n");
}
