"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Star } from "lucide-react";
import { submitReviewAction } from "@/app/actions/reviewActions";
import { BODY_MAX_LENGTH, BODY_MIN_LENGTH, TITLE_MAX_LENGTH } from "@/lib/reviews/reviewRules";

interface ReviewFormProps {
  productId: string;
  productSlug: string;
  /** Viewer state resolved on the server — the form never decides auth itself. */
  signedIn: boolean;
  canReview: boolean;
  alreadyReviewed: boolean;
}

/**
 * "Write a Review" form for the product page.
 *
 * Everything here is a convenience layer: authentication, role permission,
 * validation and the one-review-per-product rule are all enforced again in
 * `submitReviewAction`. The reviewer's identity is taken from the session
 * server-side and is never submitted by this form.
 */
export default function ReviewForm({
  productId,
  productSlug,
  signedIn,
  canReview,
  alreadyReviewed,
}: ReviewFormProps) {
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!signedIn) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white p-5 text-sm text-ink-600">
        <p className="font-semibold text-ink-800">Share your experience</p>
        <p className="mt-1">
          <Link
            href={`/login?redirect=${encodeURIComponent(`/products/${productSlug}`)}`}
            className="font-semibold text-primary-600 underline underline-offset-2 hover:text-primary-700"
          >
            Log in
          </Link>{" "}
          to write a review for this product.
        </p>
      </div>
    );
  }

  if (!canReview) return null;

  if (alreadyReviewed || submitted) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white p-5 text-sm text-ink-600">
        <p className="font-semibold text-ink-800">
          {submitted ? "Thank you for your review" : "You have already reviewed this product"}
        </p>
        <p className="mt-1">
          {submitted
            ? "It has been submitted for approval and will appear once published."
            : "Only one review per product is allowed."}
        </p>
      </div>
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (rating < 1) {
      setError("Please select a star rating.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitReviewAction({ productId, rating, title, body });
      if (result.success) {
        setSubmitted(true);
      } else {
        setError(result.error);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const bodyLength = body.trim().length;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-5">
      <div>
        <h3 className="text-sm font-semibold text-ink-800">Write a Review</h3>
        <p className="mt-0.5 text-xs text-ink-500">
          Reviews are checked by our team before they appear.
        </p>
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-xs font-semibold text-ink-700">Your rating *</legend>
        <div className="flex items-center gap-1" onMouseLeave={() => setHovered(0)}>
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = star <= (hovered || rating);
            return (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                onMouseEnter={() => setHovered(star)}
                aria-label={`${star} star${star > 1 ? "s" : ""}`}
                aria-pressed={rating === star}
                className="rounded p-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              >
                <Star
                  className={`size-6 transition-colors ${
                    filled ? "fill-amber-400 text-amber-400" : "text-gray-300"
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
          <span className="ml-2 text-xs text-ink-500">{rating > 0 ? `${rating} / 5` : "Select a rating"}</span>
        </div>
      </fieldset>

      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-700">
        Title (optional)
        <input
          type="text"
          value={title}
          maxLength={TITLE_MAX_LENGTH}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Sum up your experience"
          className="h-10 rounded-xl border border-gray-200 px-3 text-sm font-normal text-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-700">
        Your review *
        <textarea
          value={body}
          rows={4}
          maxLength={BODY_MAX_LENGTH}
          onChange={(event) => setBody(event.target.value)}
          placeholder="What did you think of the product?"
          className="resize-y rounded-xl border border-gray-200 p-3 text-sm font-normal leading-relaxed text-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        />
        <span className="text-[11px] font-normal text-ink-400">
          {bodyLength} / {BODY_MAX_LENGTH} characters (minimum {BODY_MIN_LENGTH})
        </span>
      </label>

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {submitting ? "Submitting…" : "Submit Review"}
        </button>
      </div>
    </form>
  );
}
