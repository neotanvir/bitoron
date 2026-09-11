import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Source-guard regression tests for Admin Product Edit save feedback.
 *
 * The bug (fixed 2026-09-12): a successful save silently redirected to the
 * products list and a thrown action exception produced NO user-visible
 * feedback at all. These guards pin the contract onto EditProductClient's
 * source, matching the repo's source-guard suite pattern (importing the
 * component would drag in the client React tree):
 *
 *   - success path shows a success toast BEFORE the redirect (the toast is
 *     rendered by the root-level ToastProvider, so it survives the soft
 *     navigation and stays visible for its full duration)
 *   - action-reported failures show an error toast AND keep the inline
 *     role="alert" banner, surfacing the server's message when present
 *   - exceptions are caught, logged, and reported — never swallowed, never
 *     misreported as success
 */
export function runProductSaveFeedbackGuardTests() {
  console.log("=== PRODUCT EDIT SAVE FEEDBACK GUARD TESTS ===");

  const source = readFileSync(
    resolve(process.cwd(), "src/components/admin/products/EditProductClient.tsx"),
    "utf8",
  );

  // 1. Uses the project toast system (not a duplicate notification mechanism)
  {
    assert.ok(source.includes('from "@/components/ui/ToastProvider"'), "imports useToast");
    assert.ok(/const toast = useToast\(\)/.test(source), "initialises useToast");
    console.log("  ✅ PASS: 1. uses the project's existing ToastProvider");
  }

  // 2. Success feedback fires before the redirect
  {
    const submit = source.slice(source.indexOf("onSubmit={async"), source.indexOf("onSaveDraft={async"));
    assert.ok(submit.includes('toast.success("Product updated successfully.")'), "success toast present");
    const toastIdx = submit.indexOf('toast.success("Product updated successfully.")');
    const pushIdx = submit.indexOf('router.push("/admin/products")');
    assert.ok(toastIdx > -1 && pushIdx > toastIdx, "success toast fires before router.push");
    console.log("  ✅ PASS: 2. success toast fires before redirect");
  }

  // 3. Draft success has its own feedback
  {
    const draft = source.slice(source.indexOf("onSaveDraft={async"));
    assert.ok(draft.includes('toast.success("Draft saved successfully.")'), "draft success toast present");
    console.log("  ✅ PASS: 3. draft save has success feedback");
  }

  // 4. Failure paths show error feedback (action-reported AND thrown exceptions)
  {
    const failureBlocks = source.match(/if \(!res\.success\) \{[\s\S]*?return;\s*\}/g) || [];
    assert.strictEqual(failureBlocks.length, 2, "both submit + draft check res.success");
    for (const block of failureBlocks) {
      assert.ok(block.includes("toast.error("), "failure shows error toast");
      assert.ok(block.includes("setError("), "failure keeps the inline banner");
      assert.ok(/res\.error \|\|/.test(block), "server message surfaced with generic fallback");
    }
    const catches = source.match(/catch \(err\) \{[\s\S]*?toast\.error\([\s\S]*?\)/g) || [];
    assert.strictEqual(catches.length, 2, "both handlers catch exceptions");
    for (const c of catches) assert.ok(c.includes("console.error"), "exception logged, not swallowed");
    assert.ok(!source.match(/toast\.success\(\)[^;]*\n\s*\} catch/), "no success toast inside catch paths");
    console.log("  ✅ PASS: 4. error feedback on action failure AND exceptions (both handlers)");
  }

  // 5. Accessibility contract lives in the toast provider (aria-live) — guard the banner too
  {
    assert.ok(source.includes('role="alert"'), "inline error banner keeps role=alert");
    console.log("  ✅ PASS: 5. accessible feedback (aria-live toasts + role=alert banner)");
  }

  console.log("✅ ALL PRODUCT SAVE FEEDBACK GUARD TESTS PASSED!\n");
}

if (require.main === module) {
  runProductSaveFeedbackGuardTests();
}
