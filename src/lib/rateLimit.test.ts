import assert from "node:assert";
import { checkRateLimit, resetRateLimitsForTests, resolveClientIp } from "./rateLimit";

/**
 * M5 unit regression tests for the in-process action rate limiter and the
 * rightmost-untrusted x-forwarded-for parser that keys it.
 */
export function runRateLimitTests() {
  console.log("=== M5 RATE LIMITER & CLIENT-IP RESOLUTION TESTS ===");
  resetRateLimitsForTests();

  // 1. Allows up to `max` requests from one key within the window
  {
    const rule = { window: 60, max: 3 };
    assert.ok(checkRateLimit("k1", rule, 1_000).allowed, "1st request allowed");
    assert.ok(checkRateLimit("k1", rule, 2_000).allowed, "2nd request allowed");
    assert.ok(checkRateLimit("k1", rule, 3_000).allowed, "3rd request allowed");
    console.log("  ✅ PASS: 1. allows up to max requests within the window");
  }

  // 2. Blocks max+1 and reports retryAfter bounded by the window
  {
    const rule = { window: 60, max: 3 };
    checkRateLimit("k2", rule, 4_000);
    checkRateLimit("k2", rule, 4_500);
    checkRateLimit("k2", rule, 5_000);
    const blocked = checkRateLimit("k2", rule, 6_000);
    assert.ok(!blocked.allowed, "4th request blocked");
    assert.ok(blocked.retryAfter > 0 && blocked.retryAfter <= 60, "retryAfter within window");
    const stillBlocked = checkRateLimit("k2", rule, 7_000);
    assert.ok(!stillBlocked.allowed, "still blocked inside the window");
    console.log("  ✅ PASS: 2. blocks max+1 and reports retryAfter");
  }

  // 3. Window reset: a gap longer than the window starts a fresh count
  {
    const rule = { window: 60, max: 3 };
    const t0 = 10_000;
    checkRateLimit("k3", rule, t0);
    checkRateLimit("k3", rule, t0 + 1_000);
    checkRateLimit("k3", rule, t0 + 2_000);
    assert.ok(!checkRateLimit("k3", rule, t0 + 3_000).allowed, "blocked at limit");
    // >60s after the last COUNTED request (t0+2s) — blocked requests don't
    // refresh lastRequest, mirroring Better Auth's semantics.
    const afterWindow = checkRateLimit("k3", rule, t0 + 63_000);
    assert.ok(afterWindow.allowed, "allowed again after the window elapsed");
    console.log("  ✅ PASS: 3. window reset after inactivity gap");
  }

  // 4. Independent keys (distinct IPs) get independent buckets
  {
    const rule = { window: 60, max: 2 };
    assert.ok(checkRateLimit("ip-a", rule, 1_000).allowed);
    assert.ok(checkRateLimit("ip-a", rule, 1_000).allowed);
    assert.ok(!checkRateLimit("ip-a", rule, 1_000).allowed, "ip-a exhausted");
    assert.ok(checkRateLimit("ip-b", rule, 1_000).allowed, "ip-b unaffected");
    console.log("  ✅ PASS: 4. per-key isolation");
  }

  // 5. XFF parsing: rightmost public IP wins over forgeable leftmost entries
  {
    assert.strictEqual(
      resolveClientIp("1.2.3.4, 203.0.113.9"),
      "203.0.113.9",
      "rightmost public entry (appended by our proxy) is the client IP",
    );
    assert.strictEqual(
      resolveClientIp("1.2.3.4, 10.0.0.7, 198.51.100.23"),
      "198.51.100.23",
      "skips private proxy hops walking from the right",
    );
    assert.strictEqual(
      resolveClientIp("203.0.113.9"),
      "203.0.113.9",
      "single-value XFF passes through",
    );
    console.log("  ✅ PASS: 5. rightmost-untrusted XFF resolution");
  }

  // 6. XFF parsing: all-private chains and fallbacks
  {
    assert.strictEqual(
      resolveClientIp("127.0.0.1, ::1"),
      "::1",
      "all-private chain falls back to rightmost valid (stable local key)",
    );
    assert.strictEqual(
      resolveClientIp(null, "198.51.100.5"),
      "198.51.100.5",
      "x-real-ip used when XFF absent",
    );
    assert.strictEqual(resolveClientIp(null), "unknown", "no headers -> unknown bucket");
    assert.strictEqual(
      resolveClientIp("not-an-ip, 192.0.2.1"),
      "192.0.2.1",
      "invalid entries skipped",
    );
    assert.strictEqual(
      resolveClientIp("::ffff:203.0.113.4"),
      "::ffff:203.0.113.4",
      "IPv4-mapped IPv6 accepted as a valid public address",
    );
    console.log("  ✅ PASS: 6. private chains, fallbacks, and edge cases");
  }

  resetRateLimitsForTests();
  console.log("✅ ALL RATE LIMITER TESTS PASSED!\n");
}

if (require.main === module) {
  runRateLimitTests();
}
