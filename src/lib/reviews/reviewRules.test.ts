import assert from "node:assert";
import {
  BODY_MAX_LENGTH,
  BODY_MIN_LENGTH,
  TITLE_MAX_LENGTH,
  aggregateRatings,
  canAuthorReview,
  canModerateReviews,
  validateReviewDraft,
} from "./reviewRules";

/**
 * Unit regression tests for review authorship/moderation rules, server-side
 * validation, and rating aggregation.
 */

const validBody = "Genuinely good quality and it arrived quickly.";

export function runReviewRulesUnitTests() {
  console.log("=== REVIEW RULES REGRESSION TESTS ===");

  // 1. Every intended role may author a review — not only CUSTOMER.
  {
    for (const role of ["CUSTOMER", "RESELLER", "ADMIN", "SUPER_ADMIN", "MANAGER", "STAFF"]) {
      assert.ok(canAuthorReview([role]), `${role} should be able to review`);
    }
    assert.ok(canAuthorReview(["customer"]), "role matching is case-insensitive");
    assert.ok(!canAuthorReview([]), "a user with no roles cannot review");
    assert.ok(!canAuthorReview(["GUEST"]), "an unknown role cannot review");
    console.log("  ✅ PASS: 1. All intended roles may author reviews");
  }

  // 2. Moderation is restricted to admin/manager, never customers/resellers.
  {
    for (const role of ["ADMIN", "SUPER_ADMIN", "MANAGER"]) {
      assert.ok(canModerateReviews([role]), `${role} should moderate`);
    }
    for (const role of ["CUSTOMER", "RESELLER", "STAFF", "GUEST"]) {
      assert.ok(!canModerateReviews([role]), `${role} must NOT moderate`);
    }
    console.log("  ✅ PASS: 2. Only admin/manager may moderate reviews");
  }

  // 3. Ratings outside 1–5, or non-integers, are rejected.
  {
    for (const rating of [0, 6, -1, 2.5, NaN, Infinity]) {
      const result = validateReviewDraft({ rating, body: validBody });
      assert.ok(!result.ok, `rating ${rating} must be rejected`);
    }
    for (const rating of [1, 2, 3, 4, 5]) {
      assert.ok(validateReviewDraft({ rating, body: validBody }).ok, `rating ${rating} is valid`);
    }
    console.log("  ✅ PASS: 3. Invalid ratings rejected, 1–5 accepted");
  }

  // 4. Non-numeric ratings from an untrusted client are rejected.
  {
    for (const rating of ["5; DROP TABLE", {}, [], null, undefined, "abc"]) {
      const result = validateReviewDraft({ rating, body: validBody });
      assert.ok(!result.ok, `rating ${JSON.stringify(rating)} must be rejected`);
    }
    // A numeric string is coerced and accepted — form inputs submit strings.
    assert.ok(validateReviewDraft({ rating: "4", body: validBody }).ok);
    console.log("  ✅ PASS: 4. Non-numeric ratings rejected");
  }

  // 5. Body length bounds are enforced.
  {
    assert.ok(!validateReviewDraft({ rating: 5, body: "short" }).ok, "too short rejected");
    assert.ok(!validateReviewDraft({ rating: 5, body: "   " }).ok, "whitespace-only rejected");
    assert.ok(
      !validateReviewDraft({ rating: 5, body: "x".repeat(BODY_MAX_LENGTH + 1) }).ok,
      "oversized body rejected",
    );
    assert.ok(validateReviewDraft({ rating: 5, body: "x".repeat(BODY_MIN_LENGTH) }).ok, "minimum accepted");
    assert.ok(validateReviewDraft({ rating: 5, body: "x".repeat(BODY_MAX_LENGTH) }).ok, "maximum accepted");
    console.log("  ✅ PASS: 5. Body length bounds enforced");
  }

  // 6. Title is optional, trimmed, and length-capped.
  {
    const noTitle = validateReviewDraft({ rating: 5, body: validBody });
    assert.ok(noTitle.ok && noTitle.value.title === null, "absent title becomes null");

    const blank = validateReviewDraft({ rating: 5, title: "   ", body: validBody });
    assert.ok(blank.ok && blank.value.title === null, "blank title becomes null");

    const trimmed = validateReviewDraft({ rating: 5, title: "  Good  ", body: validBody });
    assert.ok(trimmed.ok && trimmed.value.title === "Good", "title trimmed");

    assert.ok(
      !validateReviewDraft({ rating: 5, title: "x".repeat(TITLE_MAX_LENGTH + 1), body: validBody }).ok,
      "oversized title rejected",
    );
    console.log("  ✅ PASS: 6. Title optional, trimmed and capped");
  }

  // 7. Validated body is trimmed.
  {
    const result = validateReviewDraft({ rating: 4, body: `   ${validBody}   ` });
    assert.ok(result.ok && result.value.body === validBody, "body trimmed");
    console.log("  ✅ PASS: 7. Body is trimmed");
  }

  // 8. Rating aggregation is derived and correct.
  {
    assert.deepStrictEqual(aggregateRatings([]), { ratingAverage: 0, ratingCount: 0 }, "no reviews → 0/0");
    assert.deepStrictEqual(aggregateRatings([5]), { ratingAverage: 5, ratingCount: 1 });
    assert.deepStrictEqual(aggregateRatings([5, 4]), { ratingAverage: 4.5, ratingCount: 2 });
    assert.deepStrictEqual(aggregateRatings([5, 4, 4]), { ratingAverage: 4.3, ratingCount: 3 }, "rounded to 1dp");
    assert.deepStrictEqual(aggregateRatings([1, 1, 1, 1]), { ratingAverage: 1, ratingCount: 4 });
    console.log("  ✅ PASS: 8. Rating aggregation derived correctly");
  }

  console.log("=== ALL REVIEW RULES TESTS PASSED ===\n");
}

if (require.main === module) {
  try {
    runReviewRulesUnitTests();
  } catch (err) {
    console.error("❌ REVIEW RULES TEST FAILED:", err);
    process.exit(1);
  }
}
