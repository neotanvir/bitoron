import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { planSessionBootstrap, type InitialAuthStatus } from "./sessionBootstrap";

/**
 * Regression tests for guest session bootstrap (C7).
 *
 * The root layout already resolves who is viewing. Previously the AuthProvider
 * received only `initialUser`, so a CONFIRMED guest and a FAILED lookup both
 * arrived as `null` and the client re-asked the server on every page load —
 * a server-action round-trip per logged-out page view that could only ever
 * return null again.
 *
 * The round-trip is now skipped ONLY for a confirmed guest. The safety
 * property that motivated the original unconditional refresh must survive:
 * a stale localStorage session must never leave a phantom user signed in,
 * because `activeUser` falls back to `session.user` and any FK-constrained
 * write made "as" that user fails.
 */
export function runSessionBootstrapTests() {
  console.log("=== GUEST SESSION BOOTSTRAP (C7) TESTS ===");

  // 1. Authenticated: the server already sent the user — no round-trip, and
  //    the cached session is kept (it carries client-side fields).
  {
    const plan = planSessionBootstrap("authenticated");
    assert.strictEqual(plan.refreshFromServer, false, "authenticated must not re-ask the server");
    assert.strictEqual(plan.clearStoredSession, false, "a valid session must NOT be cleared");
    assert.strictEqual(plan.adoptStoredSession, true, "cached session still adopted");
    assert.strictEqual(plan.hydrateImmediately, true, "hydrates without waiting on the server");
    console.log("  ✅ PASS: 1. authenticated -> no round-trip, session preserved");
  }

  // 2. Confirmed guest: the optimization. No round-trip, and the cached
  //    session is dropped because the server just said there is none.
  {
    const plan = planSessionBootstrap("guest");
    assert.strictEqual(plan.refreshFromServer, false, "confirmed guest must NOT re-ask the server");
    assert.strictEqual(plan.clearStoredSession, true, "stale cached session must be cleared");
    assert.strictEqual(plan.hydrateImmediately, true, "hydrates immediately");
    console.log("  ✅ PASS: 2. confirmed guest -> round-trip skipped, storage cleared");
  }

  // 3. Unresolved: the server could not tell. Behaviour must be IDENTICAL to
  //    the old unconditional path — adopt the cached session, then verify it.
  {
    const plan = planSessionBootstrap("unresolved");
    assert.strictEqual(plan.refreshFromServer, true, "unresolved MUST verify against the server");
    assert.strictEqual(plan.adoptStoredSession, true, "cached session adopted pending verification");
    assert.strictEqual(plan.clearStoredSession, false, "not cleared blindly — refreshSession decides");
    assert.strictEqual(plan.hydrateImmediately, false, "hydration waits for the verification");
    console.log("  ✅ PASS: 3. unresolved -> original verify-then-decide behaviour preserved");
  }

  // 4. Stale localStorage can never survive as a phantom signed-in user.
  //    Either the cached session is cleared, or it is verified by the server.
  //    No status may both keep it AND skip verification.
  {
    const statuses: InitialAuthStatus[] = ["authenticated", "guest", "unresolved"];
    for (const status of statuses) {
      const plan = planSessionBootstrap(status);
      const trustedBlindly =
        plan.adoptStoredSession && !plan.clearStoredSession && !plan.refreshFromServer;

      if (status === "authenticated") {
        // Safe: the server sent a real user for THIS request, and authUser
        // takes precedence over the cached session in `activeUser`.
        assert.strictEqual(trustedBlindly, true, "authenticated legitimately trusts the session");
      } else {
        assert.strictEqual(
          trustedBlindly,
          false,
          `${status}: a cached session must be cleared or verified, never trusted blindly — ` +
            "otherwise activeUser falls back to a phantom User.id and FK-constrained writes fail",
        );
      }
    }

    // The guest path must not even transiently adopt the stale session.
    const guest = planSessionBootstrap("guest");
    assert.strictEqual(guest.adoptStoredSession, false, "guest never adopts the stale session");
    console.log("  ✅ PASS: 4. stale localStorage is always cleared or verified, never trusted");
  }

  // 5. Exactly one status skips the round-trip while having no user: guest.
  {
    const skipping = (["authenticated", "guest", "unresolved"] as InitialAuthStatus[]).filter(
      (s) => !planSessionBootstrap(s).refreshFromServer,
    );
    assert.deepStrictEqual(skipping.sort(), ["authenticated", "guest"], "only these skip the round-trip");

    // An unknown/garbled value must fail SAFE (verify), never silently skip.
    const unknown = planSessionBootstrap("something-else" as InitialAuthStatus);
    assert.strictEqual(unknown.refreshFromServer, true, "unknown status falls back to verifying");
    assert.strictEqual(unknown.clearStoredSession, false, "unknown status does not blindly clear");
    console.log("  ✅ PASS: 5. only guest/authenticated skip the round-trip; unknown fails safe");
  }

  // 6. Source guards: the server must actually distinguish the two no-user
  //    cases, and a failed ROLE load must not be reported as a guest.
  {
    const serverAuth = readFileSync(resolve(process.cwd(), "src/lib/auth/serverAuth.ts"), "utf8");
    assert.ok(
      /export async function resolveViewerIdentity/.test(serverAuth),
      "serverAuth must expose resolveViewerIdentity",
    );
    assert.ok(
      /status:\s*"guest"/.test(serverAuth) && /status:\s*"unresolved"/.test(serverAuth),
      "resolveViewerIdentity must report guest and unresolved separately",
    );

    // The role/permission load is wrapped so a DB failure yields `unresolved`,
    // never `guest` — a transient error must not sign a real user out.
    const body = serverAuth.slice(
      serverAuth.indexOf("export async function resolveViewerIdentity"),
      serverAuth.indexOf("export async function tryGetAuthenticatedUser"),
    );
    const guestIndex = body.indexOf('status: "guest"');
    const rolesIndex = body.indexOf("getCurrentUserRolesAndPermissions");
    assert.ok(guestIndex > -1 && rolesIndex > -1, "both branches present");
    assert.ok(
      guestIndex < rolesIndex,
      "guest is only returned for a missing session, before roles are loaded",
    );
    assert.strictEqual(
      (body.match(/status:\s*"unresolved"/g) ?? []).length,
      2,
      "both the session lookup and the role load must fall back to unresolved",
    );
    console.log("  ✅ PASS: 6. server distinguishes guest from unresolved; role failure != guest");
  }

  // 7. Source guard: the provider must drive its mount off the plan, and the
  //    layout must pass the resolved status through.
  {
    const provider = readFileSync(resolve(process.cwd(), "src/components/auth/AuthProvider.tsx"), "utf8");
    assert.ok(/planSessionBootstrap\(/.test(provider), "AuthProvider must use planSessionBootstrap");
    assert.ok(
      !/if \(!initialUser\)\s*\{\s*refreshSession\(\)/.test(provider),
      "the unconditional guest refresh must be gone",
    );
    assert.ok(
      /initialAuthStatus\s*\?\?\s*\(initialUser \? "authenticated" : "unresolved"\)/.test(provider),
      "omitting initialAuthStatus must fall back to the original behaviour",
    );

    const layout = readFileSync(resolve(process.cwd(), "src/app/layout.tsx"), "utf8");
    assert.ok(/resolveViewerIdentity\(\)/.test(layout), "layout must resolve the viewer");
    assert.ok(/initialAuthStatus=\{viewerIdentity.status\}/.test(layout), "layout must pass the status");
    console.log("  ✅ PASS: 7. provider consumes the plan; layout supplies the resolved status");
  }

  console.log("✅ ALL GUEST SESSION BOOTSTRAP TESTS PASSED!\n");
}

if (require.main === module) {
  runSessionBootstrapTests();
}
