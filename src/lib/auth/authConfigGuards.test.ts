import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Config guard test (H8): `revokeSessionsOnPasswordReset: true` must stay set
 * in the Better Auth config. Importing the auth module here would drag in
 * Prisma/Nodemailer and environment-dependent initialization, so — matching the
 * repo's pure-regression-suite pattern — the guard asserts the flag is present
 * in the config source. If someone removes it, this suite fails with the
 * security rationale below.
 */
export function runAuthConfigGuardTests() {
  console.log("=== AUTH CONFIG GUARD REGRESSION TESTS ===");

  const configPath = resolve(process.cwd(), "src/lib/auth/betterAuth.ts");
  const source = readFileSync(configPath, "utf8");

  // 1. Password reset must revoke other sessions
  {
    assert.ok(
      /revokeSessionsOnPasswordReset\s*:\s*true/.test(source),
      "betterAuth.ts must set emailAndPassword.revokeSessionsOnPasswordReset: true — " +
        "without it, a session stolen before a reset stays signed in after the owner " +
        "reclaims the account",
    );
    console.log("  ✅ PASS: 1. revokeSessionsOnPasswordReset is enabled");
  }

  // 2. The change must not disturb the normal login/session configuration
  {
    assert.ok(/autoSignIn\s*:\s*true/.test(source), "autoSignIn stays enabled");
    assert.ok(/expiresIn\s*:\s*60 \* 60 \* 24 \* 7/.test(source), "7-day session expiry unchanged");
    assert.ok(/trustedOrigins/.test(source), "trustedOrigins allowlist unchanged");
    console.log("  ✅ PASS: 2. login/session config unchanged (autoSignIn, 7-day expiry, trustedOrigins)");
  }

  console.log("  Auth config guard: all tests passed.\n");
}
