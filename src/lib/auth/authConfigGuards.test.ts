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
 *
 * M5 additions (3-5): durable rate limiting config, trustedProxies, throttled
 * public actions, removed cookie-write action, exact better-auth pin, and the
 * dev-only admin demo banner — all asserted as source guards for the same
 * reason.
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

  // 3. M5: explicit, durable rate limiting (not library defaults)
  {
    assert.ok(
      /rateLimit\s*:\s*\{[\s\S]*?enabled\s*:\s*true[\s\S]*?storage\s*:\s*"database"/.test(source),
      "betterAuth.ts must set rateLimit { enabled: true, storage: \"database\" } — " +
        "defaults are prod-only and in-memory (silent in dev/staging, wiped on redeploy)",
    );
    assert.ok(
      /trustedProxies/.test(source),
      "advanced.ipAddress.trustedProxies must stay configured — without it a multi-hop " +
        "x-forwarded-for collapses all clients into one shared per-path bucket",
    );
    console.log("  ✅ PASS: 3. rateLimit { enabled, storage: database } + trustedProxies configured");
  }

  // 4. M5: the public enumeration-oracle actions stay throttled
  {
    const actionsPath = resolve(process.cwd(), "src/lib/actions/sessionActions.ts");
    const actionsSource = readFileSync(actionsPath, "utf8");
    assert.ok(
      actionsSource.includes('isPublicActionThrottled("login-identifier")'),
      "resolveLoginIdentifierAction must rate-limit (phone→email existence oracle)",
    );
    assert.ok(
      actionsSource.includes('isPublicActionThrottled("registration-conflicts")'),
      "checkRegistrationConflictsAction must rate-limit (explicit existence oracle)",
    );
    assert.ok(
      !/export\s+async\s+function\s+setSessionCookieAction/.test(actionsSource),
      "setSessionCookieAction (public arbitrary-value cookie write) must stay removed",
    );
    console.log("  ✅ PASS: 4. public auth actions throttled; setSessionCookieAction stays removed");
  }

  // 5. M5: better-auth pinned to the audited version (defaults are load-bearing)
  {
    const pkgPath = resolve(process.cwd(), "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    assert.ok(
      pkg.dependencies["better-auth"] === "1.6.25",
      "better-auth must stay pinned to exact 1.6.25 — the rate-limit defaults this " +
        "config relies on were verified against that version",
    );
    const adminLoginPath = resolve(process.cwd(), "src/components/admin/AdminLogin.tsx");
    const adminSource = readFileSync(adminLoginPath, "utf8");
    assert.ok(
      /NODE_ENV === "development"[\s\S]*Demo:/.test(adminSource),
      "AdminLogin demo-credentials banner must stay dev-only (no privileged account " +
        "identities in production)",
    );
    console.log("  ✅ PASS: 5. better-auth pinned exactly; admin demo banner dev-only");
  }

  // 6. Phase A: email stays OPTIONAL on /register (phone-first product rule).
  //    The page must keep requireEmail={false}, the client must derive the
  //    sentinel identifier for blank emails, and the pre-flight duplicate
  //    check (which works around Better Auth's email-only duplicate
  //    pre-check — the root cause of the historical "Failed to create user")
  //    must stay wired.
  {
    const pagePath = resolve(process.cwd(), "src/app/(auth)/register/page.tsx");
    const pageSource = readFileSync(pagePath, "utf8");
    assert.ok(
      /requireEmail=\{false\}/.test(pageSource),
      "register/page.tsx must pass requireEmail={false} — email is optional for customers AND resellers (460bb6b)",
    );

    const clientPath = resolve(process.cwd(), "src/lib/auth/betterAuthClient.ts");
    const clientSource = readFileSync(clientPath, "utf8");
    assert.ok(
      /const identifier = trimmedEmail\s*\?\s*trimmedEmail\s*:\s*createPhoneEmail\(normalizedPhone\)/.test(clientSource),
      "register() must derive the {phone}@phone.bitoron.bd sentinel when the email is blank",
    );
    assert.ok(
      clientSource.includes("checkRegistrationConflictsAction("),
      "register() must keep the pre-flight duplicate check (duplicate phones otherwise surface as the generic 'Failed to create user')",
    );
    assert.ok(
      clientSource.includes("mapSignUpErrorMessage("),
      "register() error branches must use mapSignUpErrorMessage — never surface the generic library failure raw",
    );
    console.log("  ✅ PASS: 6. /register keeps email optional (sentinel + pre-flight conflict check wired)");
  }

  console.log("  Auth config guard: all tests passed.\n");
}
