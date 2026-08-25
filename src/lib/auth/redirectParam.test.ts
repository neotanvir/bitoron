import assert from "node:assert";
import { extractRedirectParam, sanitizeRedirect } from "./redirect";

/**
 * Unit regression tests for M4 post-login redirect parameter resolution.
 */
export function runRedirectParamTests() {
  console.log("=== M4 REDIRECT PARAMETER RESOLUTION & SANITIZATION TESTS ===");

  // 1. Parameter Priority: redirect > redirectTo > callbackUrl
  {
    const target = extractRedirectParam({
      redirect: "/admin/orders",
      redirectTo: "/reseller/wallets",
      callbackUrl: "/profile",
    });
    assert.strictEqual(target, "/admin/orders", "redirect parameter takes highest priority");
    console.log("  ✅ PASS: 1. Redirect parameter priority (redirect > redirectTo > callbackUrl)");
  }

  // 2. redirectTo Compatibility (Middleware & Legacy Server Pages)
  {
    const target = extractRedirectParam({
      redirectTo: "/reseller/settings",
      callbackUrl: "/profile",
    });
    assert.strictEqual(target, "/reseller/settings", "redirectTo is recognized when redirect is absent");
    console.log("  ✅ PASS: 2. redirectTo compatibility");
  }

  // 3. callbackUrl Compatibility
  {
    const target = extractRedirectParam({
      callbackUrl: "/checkout?step=payment",
    });
    assert.strictEqual(target, "/checkout?step=payment", "callbackUrl is recognized when redirect and redirectTo are absent");
    console.log("  ✅ PASS: 3. callbackUrl compatibility");
  }

  // 4. Open Redirect Rejection (External Domain, Protocol-Relative, Malformed Scheme)
  {
    assert.strictEqual(sanitizeRedirect("https://attacker.com"), "/", "Rejects external absolute URLs");
    assert.strictEqual(sanitizeRedirect("//attacker.com/steal"), "/", "Rejects protocol-relative URLs");
    assert.strictEqual(sanitizeRedirect("javascript:alert(1)"), "/", "Rejects javascript URI scheme");
    assert.strictEqual(
      extractRedirectParam({ redirect: "https://evil.com/phishing" }),
      "/",
      "extractRedirectParam rejects external URLs and returns fallback",
    );
    console.log("  ✅ PASS: 4. Open redirect rejection (external, protocol-relative, malformed)");
  }

  // 5. Query String Preservation
  {
    const target = extractRedirectParam({
      redirect: "/admin/orders?status=PENDING&page=2",
    });
    assert.strictEqual(
      target,
      "/admin/orders?status=PENDING&page=2",
      "Preserves path and full query string intact",
    );
    console.log("  ✅ PASS: 5. Query string preservation");
  }

  // 6. Array Search Params Handling (Next.js Multi-Value Params)
  {
    const target = extractRedirectParam({
      redirect: ["/admin/products", "/other"],
    });
    assert.strictEqual(target, "/admin/products", "Takes first element when searchParam is an array");
    console.log("  ✅ PASS: 6. Array search params handling");
  }

  console.log("✅ ALL REDIRECT PARAMETER TESTS PASSED!\n");
}

if (require.main === module) {
  runRedirectParamTests();
}
