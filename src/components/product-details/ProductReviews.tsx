import { BadgeCheck } from "lucide-react";
import RatingStars from "@/components/ui/RatingStars";
import type { ProductReview } from "@/lib/productDetail";

interface ProductReviewsProps {
  reviews: ProductReview[];
  rating: number;
  reviewCount: number;
  /** "Write a Review" form / sign-in prompt, rendered under the review list. */
  reviewForm?: React.ReactNode;
}

/** Distribution bar for one star level. */
function RatingBar({ stars, count, total }: { stars: number; count: number; total: number }) {
  const percent = total === 0 ? 0 : Math.round((count / total) * 100);
  return (
    <div className="flex items-center gap-2 text-xs text-ink-500">
      <span className="w-8 shrink-0">{stars}★</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
        <div className="h-full rounded-full bg-primary-500" style={{ width: `${percent}%` }} />
      </div>
      <span className="w-8 shrink-0 text-right">{count}</span>
    </div>
  );
}

export default function ProductReviews({ reviews, rating, reviewCount, reviewForm }: ProductReviewsProps) {
  // A product with no published reviews still renders, so signed-in shoppers
  // can reach the "Write a Review" form. Previously this returned null and the
  // tab was empty.
  if (reviews.length === 0) {
    return (
      <section aria-labelledby="reviews-heading" className="flex flex-col gap-6">
        <h2 id="reviews-heading" className="text-lg font-bold text-ink-900">
          Customer Reviews
        </h2>
        <p className="rounded-2xl border border-gray-100 bg-white p-5 text-sm text-ink-500">
          No reviews yet. Be the first to review this product.
        </p>
        {reviewForm}
      </section>
    );
  }

  const distribution = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: reviews.filter((review) => review.rating === stars).length,
  }));

  return (
    <section aria-labelledby="reviews-heading" className="flex flex-col gap-6">
      <h2 id="reviews-heading" className="text-lg font-bold text-ink-900">
        Customer Reviews
      </h2>

      <div className="grid gap-6 rounded-2xl border border-gray-100 bg-white p-5 sm:grid-cols-[180px_1fr]">
        <div className="flex flex-col items-center justify-center gap-1 text-center">
          <span className="text-3xl font-extrabold text-ink-900">{rating.toFixed(1)}</span>
          <RatingStars rating={rating} starClassName="size-4" />
          <span className="text-xs text-ink-500">{reviewCount} reviews</span>
        </div>

        <div className="flex flex-col justify-center gap-1.5">
          {distribution.map((row) => (
            <RatingBar key={row.stars} stars={row.stars} count={row.count} total={reviews.length} />
          ))}
        </div>
      </div>

      <ul className="flex flex-col gap-4">
        {reviews.map((review) => (
          <li key={review.id} className="rounded-2xl border border-gray-100 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-600"
                >
                  {review.author
                    .split(" ")
                    .map((part) => part[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                    {review.author}
                    {review.verifiedPurchase && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success-600">
                        <BadgeCheck className="size-3.5" aria-hidden="true" />
                        Verified purchase
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-ink-400">{review.date}</p>
                </div>
              </div>
              <RatingStars rating={review.rating} starClassName="size-3.5" />
            </div>

            {review.title && (
              <p className="mt-3 text-sm font-semibold text-ink-900">{review.title}</p>
            )}
            <p className="mt-1 text-sm leading-relaxed text-ink-600">{review.body}</p>
          </li>
        ))}
      </ul>

      {reviewForm}
    </section>
  );
}
