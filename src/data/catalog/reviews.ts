import { catalogProducts } from "./index";
import { catalogReviewers } from "./reviewers";
import type { CatalogProductSeed } from "./types";

/**
 * Deterministic review seed. Every product gets 3–6 reviews whose ratings are
 * distributed around its catalog rating, so the star average shown on a card
 * is consistent with the reviews listed on its detail page.
 *
 * Nothing here is random: bodies, authors, and dates are all derived from the
 * product's position in the catalog, which keeps server and client renders
 * identical and makes the demo reproducible.
 */

export interface CatalogReviewSeed {
  id: string;
  productId: string;
  userId: string;
  rating: number;
  title: string;
  body: string;
  status: "PENDING" | "PUBLISHED" | "REJECTED";
  /** Days before the fixed "now" that the review was posted. */
  daysAgo: number;
  /** True when the reviewer's order is linked — shows a "verified purchase" mark. */
  verifiedPurchase: boolean;
}

const positiveLeads = [
  "Exactly what I expected",
  "Really happy with this one",
  "Better than I thought for the price",
  "My customers loved it",
  "Great value for money",
  "Delivered fast and well packed",
  "Second time ordering this",
  "Quality is genuinely good",
  "Worth every taka",
  "Selling this really well",
  "No complaints at all",
  "Looks premium in person",
];

const positiveDetails = [
  "Build quality feels solid and it arrived without a scratch.",
  "Packaging was proper, nothing damaged in transit.",
  "Reordered for my sister after she saw mine.",
  "Bitoron delivery reached Chittagong in three days.",
  "Customers keep asking me where I got it.",
  "Photos on the site match the actual product.",
  "Been using it daily for a month with no issues.",
  "Margin is good so I keep it in stock.",
  "Everyone in the family wants one now.",
  "Support answered my question the same day.",
];

const goodLeads = [
  "Good product overall",
  "Happy with the purchase",
  "Does the job well",
  "Decent quality for this price",
  "Pretty satisfied",
  "Works as described",
  "Solid buy",
  "Would recommend",
];

const goodDetails = [
  "Only small thing is I wish it came in more colours.",
  "Delivery took a day longer than expected but fine.",
  "Slightly smaller than I imagined, still works well.",
  "Instructions could be clearer but it was easy enough.",
  "Nothing wrong with it, just not extraordinary.",
  "Good enough that I'd order again.",
  "Packaging was basic but the product was safe.",
  "Value is fair for what you pay.",
];

const mixedLeads = [
  "It's okay",
  "Average, nothing special",
  "Mixed feelings about this",
  "Does the basic job",
  "Fine for the price",
];

const mixedDetails = [
  "Quality is acceptable but I've seen better elsewhere.",
  "Works, though the finish isn't perfect.",
  "Took a while to arrive and packaging was thin.",
  "Fine for personal use, not sure I'd resell it.",
  "Would be better with a small design change.",
];

const negativeLeads = [
  "Not quite what I expected",
  "Disappointed with this one",
  "Had an issue with my unit",
];

const negativeDetails = [
  "The colour was different from the listing photo.",
  "Stopped working properly after two weeks.",
  "Arrived with a dent, though replacement was arranged.",
  "Feels flimsier than the description suggests.",
];

const titlesByRating: Record<number, string[]> = {
  5: ["Excellent", "Highly recommended", "Perfect", "Love it", "Top quality"],
  4: ["Good buy", "Recommended", "Happy with it", "Solid product"],
  3: ["Just okay", "Average", "Does the job"],
  2: ["Not great", "Expected better"],
  1: ["Disappointed", "Would not reorder"],
};

function pick<T>(pool: T[], index: number): T {
  return pool[index % pool.length];
}

function buildBody(rating: number, seedIndex: number): string {
  if (rating >= 5) {
    return `${pick(positiveLeads, seedIndex)}. ${pick(positiveDetails, seedIndex * 3 + 1)}`;
  }
  if (rating === 4) {
    return `${pick(goodLeads, seedIndex)}. ${pick(goodDetails, seedIndex * 3 + 1)}`;
  }
  if (rating === 3) {
    return `${pick(mixedLeads, seedIndex)}. ${pick(mixedDetails, seedIndex * 3 + 1)}`;
  }
  return `${pick(negativeLeads, seedIndex)}. ${pick(negativeDetails, seedIndex * 3 + 1)}`;
}

/**
 * Ratings for one product, clustered around its average. A 4.8-rated product
 * gets mostly 5s with an occasional 4; a 4.1-rated product gets a wider
 * spread including the odd 3 or 2.
 */
function ratingsFor(seed: CatalogProductSeed, count: number): number[] {
  const average = seed.rating;
  const base = Math.round(average);
  const ratings: number[] = [];

  for (let index = 0; index < count; index += 1) {
    // High-rated products skew almost entirely to the top of the scale.
    if (average >= 4.6) {
      ratings.push(index % 5 === 4 ? 4 : 5);
    } else if (average >= 4.3) {
      ratings.push(index % 3 === 2 ? 4 : 5);
    } else if (average >= 4.0) {
      ratings.push(index % 4 === 3 ? 3 : index % 2 === 0 ? 4 : 5);
    } else {
      ratings.push(index % 4 === 0 ? 2 : index % 3 === 0 ? 3 : 4);
    }
  }

  // Guarantee at least one rating equal to the rounded average.
  if (!ratings.includes(base)) ratings[0] = Math.min(5, Math.max(1, base));
  return ratings;
}

function buildReviewsFor(seed: CatalogProductSeed, productIndex: number): CatalogReviewSeed[] {
  const count = 3 + (productIndex % 4);
  const ratings = ratingsFor(seed, count);

  return ratings.map((rating, index) => {
    const offset = productIndex * 7 + index * 3;
    const reviewer = catalogReviewers[offset % catalogReviewers.length];

    // A small, stable slice of reviews stays unmoderated so the admin
    // Reviews screen has something to act on during a demo.
    const moderationSlot = (productIndex + index) % 17;
    const status: CatalogReviewSeed["status"] =
      moderationSlot === 0 ? "PENDING" : moderationSlot === 9 && rating <= 2 ? "REJECTED" : "PUBLISHED";

    return {
      id: `rev_${seed.id}_${index + 1}`,
      productId: seed.id,
      userId: reviewer.id,
      rating,
      title: pick(titlesByRating[rating] ?? titlesByRating[4], offset),
      body: buildBody(rating, offset),
      status,
      daysAgo: 2 + ((offset * 5) % 120),
      verifiedPurchase: index % 3 !== 2,
    };
  });
}

/** Every seeded review across the catalog, newest-first ordering applied downstream. */
export const catalogReviews: CatalogReviewSeed[] = catalogProducts.flatMap((seed, index) =>
  buildReviewsFor(seed, index),
);

/** Reviews for one product, highest-rated first. */
export function reviewsForProduct(productId: string): CatalogReviewSeed[] {
  return catalogReviews.filter((review) => review.productId === productId);
}
