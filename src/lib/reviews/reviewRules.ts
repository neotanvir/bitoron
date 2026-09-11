/**
 * Pure, framework-free review rules. Kept out of the server action so the
 * validation and aggregation logic can be unit tested without a database or an
 * authenticated session.
 */

/** Roles permitted to write a review. Staff/manager and admin included, not only customers. */
export const REVIEW_AUTHOR_ROLES = ["CUSTOMER", "RESELLER", "ADMIN", "SUPER_ADMIN", "MANAGER", "STAFF"] as const;

/** Roles permitted to moderate (publish/reject/delete) reviews. */
export const REVIEW_MODERATOR_ROLES = ["ADMIN", "SUPER_ADMIN", "MANAGER"] as const;

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const BODY_MIN_LENGTH = 10;
export const BODY_MAX_LENGTH = 2000;
export const TITLE_MAX_LENGTH = 120;

export interface ReviewDraft {
  rating: unknown;
  title?: unknown;
  body: unknown;
}

export interface ValidatedReview {
  rating: number;
  title: string | null;
  body: string;
}

export type ReviewValidation =
  | { ok: true; value: ValidatedReview }
  | { ok: false; error: string };

/**
 * Validates a submitted review. Runs server-side; the browser is never trusted
 * to have enforced any of this.
 */
export function validateReviewDraft(draft: ReviewDraft): ReviewValidation {
  const ratingNumber = typeof draft.rating === "number" ? draft.rating : Number(draft.rating);
  if (!Number.isInteger(ratingNumber) || ratingNumber < RATING_MIN || ratingNumber > RATING_MAX) {
    return { ok: false, error: `Rating must be a whole number from ${RATING_MIN} to ${RATING_MAX}.` };
  }

  const bodyRaw = typeof draft.body === "string" ? draft.body.trim() : "";
  if (bodyRaw.length < BODY_MIN_LENGTH) {
    return { ok: false, error: `Please write at least ${BODY_MIN_LENGTH} characters.` };
  }
  if (bodyRaw.length > BODY_MAX_LENGTH) {
    return { ok: false, error: `Review must be ${BODY_MAX_LENGTH} characters or fewer.` };
  }

  const titleRaw = typeof draft.title === "string" ? draft.title.trim() : "";
  if (titleRaw.length > TITLE_MAX_LENGTH) {
    return { ok: false, error: `Title must be ${TITLE_MAX_LENGTH} characters or fewer.` };
  }

  return { ok: true, value: { rating: ratingNumber, title: titleRaw || null, body: bodyRaw } };
}

/** True when any of the user's roles is allowed to author a review. */
export function canAuthorReview(roles: string[]): boolean {
  return roles.some((role) => (REVIEW_AUTHOR_ROLES as readonly string[]).includes(role.toUpperCase()));
}

/** True when any of the user's roles is allowed to moderate reviews. */
export function canModerateReviews(roles: string[]): boolean {
  return roles.some((role) => (REVIEW_MODERATOR_ROLES as readonly string[]).includes(role.toUpperCase()));
}

/**
 * Rating aggregate derived from PUBLISHED reviews only.
 *
 * Returned as `{ ratingAverage, ratingCount }` to write straight onto Product.
 * The average is rounded to one decimal, matching how it is displayed. An empty
 * list yields 0/0 rather than NaN.
 */
export function aggregateRatings(ratings: number[]): { ratingAverage: number; ratingCount: number } {
  if (ratings.length === 0) return { ratingAverage: 0, ratingCount: 0 };
  const total = ratings.reduce((sum, r) => sum + r, 0);
  return {
    ratingAverage: Math.round((total / ratings.length) * 10) / 10,
    ratingCount: ratings.length,
  };
}
