"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth, tryGetAuthenticatedUser } from "@/lib/auth/serverAuth";

import {
  aggregateRatings,
  canAuthorReview,
  canModerateReviews,
  validateReviewDraft,
} from "@/lib/reviews/reviewRules";

export interface SubmitReviewInput {
  productId: string;
  rating: number;
  title?: string;
  body: string;
}

export type SubmitReviewResult =
  | { success: true; status: "PENDING" | "PUBLISHED" }
  | { success: false; error: string };

/**
 * Recomputes a product's rating aggregate from its PUBLISHED reviews.
 *
 * Always derived, never supplied by the caller, and always executed inside the
 * caller's transaction so the review write and the aggregate move together —
 * two concurrent submissions cannot interleave into a stale average.
 */
async function recomputeProductRating(tx: Prisma.TransactionClient, productId: string): Promise<void> {
  const published = await tx.review.findMany({
    where: { productId, status: "PUBLISHED" },
    select: { rating: true },
  });
  const { ratingAverage, ratingCount } = aggregateRatings(published.map((r) => r.rating));
  await tx.product.update({ where: { id: productId }, data: { ratingAverage, ratingCount } });
}

/**
 * Creates a review for the authenticated user.
 *
 * Security posture:
 *  - authentication is required; there is no anonymous path,
 *  - the reviewer is ALWAYS the session user — `userId` is never read from the
 *    client, so a submitted id cannot be spoofed,
 *  - the role check runs server-side against the user's real roles,
 *  - the product must exist, be published and not soft-deleted,
 *  - rating/title/body are validated server-side,
 *  - one review per user per product is enforced by the
 *    `@@unique([productId, userId])` constraint, caught below as P2002.
 *
 * New reviews are created PENDING, honouring the existing moderation workflow
 * (`ReviewStatus` defaults to PENDING and the storefront only renders
 * PUBLISHED). Reviews are not auto-published.
 */
export async function submitReviewAction(input: SubmitReviewInput): Promise<SubmitReviewResult> {
  try {
    const identity = await requireAuth();
    const user = await tryGetAuthenticatedUser();
    if (!user) return { success: false, error: "You must be signed in to write a review." };
    if (!canAuthorReview(user.roles)) {
      return { success: false, error: "Your account is not permitted to write reviews." };
    }

    const validation = validateReviewDraft(input);
    if (!validation.ok) return { success: false, error: validation.error };

    const productId = typeof input.productId === "string" ? input.productId.trim() : "";
    if (!productId) return { success: false, error: "Product not specified." };

    const product = await prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true, slug: true, status: true },
    });
    if (!product) return { success: false, error: "Product not found." };
    if (product.status !== "ACTIVE") {
      return { success: false, error: "This product is not open for reviews." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.review.create({
        data: {
          productId: product.id,
          // Session-derived, never client-supplied.
          userId: identity.id,
          rating: validation.value.rating,
          title: validation.value.title,
          body: validation.value.body,
          // Explicit rather than relying on the column default, so the
          // moderation intent is visible at the call site.
          status: "PENDING",
        },
      });
      // A PENDING review changes no aggregate, but recomputing keeps the
      // stored value authoritative even if it had drifted.
      await recomputeProductRating(tx, product.id);
    });

    revalidatePath(`/products/${product.slug}`);
    return { success: true, status: "PENDING" };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { success: false, error: "You have already reviewed this product." };
    }
    const message = error instanceof Error ? error.message : "Failed to submit review.";
    if (message.startsWith("UNAUTHENTICATED") || message.includes("FORBIDDEN")) {
      return { success: false, error: "You must be signed in to write a review." };
    }
    console.error("[reviews] submit failed:", message);
    return { success: false, error: "Failed to submit review. Please try again." };
  }
}

export type ModerateReviewResult = { success: true } | { success: false; error: string };

/**
 * Publishes or rejects a single review. Moderator-only, audited, and always
 * followed by an aggregate recompute inside the same transaction.
 */
export async function moderateReviewAction(
  reviewId: string,
  status: "PUBLISHED" | "REJECTED",
): Promise<ModerateReviewResult> {
  try {
    const user = await tryGetAuthenticatedUser();
    if (!user) return { success: false, error: "Not signed in." };
    if (!canModerateReviews(user.roles)) {
      return { success: false, error: "You are not permitted to moderate reviews." };
    }
    if (status !== "PUBLISHED" && status !== "REJECTED") {
      return { success: false, error: "Invalid review status." };
    }

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, productId: true, status: true, product: { select: { slug: true } } },
    });
    if (!review) return { success: false, error: "Review not found." };

    await prisma.$transaction(async (tx) => {
      await tx.review.update({ where: { id: review.id }, data: { status } });
      await recomputeProductRating(tx, review.productId);
      // Audited in the same transaction, matching the admin catalog actions.
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: status === "PUBLISHED" ? "REVIEW_PUBLISHED" : "REVIEW_REJECTED",
          entityType: "Review",
          entityId: review.id,
          details: { from: review.status, to: status, productId: review.productId },
        },
      });
    });

    revalidatePath("/admin/reviews");
    if (review.product?.slug) revalidatePath(`/products/${review.product.slug}`);
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update review.";
    console.error("[reviews] moderate failed:", message);
    return { success: false, error: "Failed to update review." };
  }
}

/**
 * Deletes one specific review. Deliberately single-target — there is no bulk or
 * predicate-based delete — moderator-only, and audited.
 */
export async function deleteReviewAction(reviewId: string): Promise<ModerateReviewResult> {
  try {
    const user = await tryGetAuthenticatedUser();
    if (!user) return { success: false, error: "Not signed in." };
    if (!canModerateReviews(user.roles)) {
      return { success: false, error: "You are not permitted to delete reviews." };
    }

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, productId: true, rating: true, userId: true, product: { select: { slug: true } } },
    });
    if (!review) return { success: false, error: "Review not found." };

    await prisma.$transaction(async (tx) => {
      // Audit first: once the row is gone its details cannot be read back.
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "REVIEW_DELETED",
          entityType: "Review",
          entityId: review.id,
          details: { productId: review.productId, authorId: review.userId, rating: review.rating },
        },
      });
      await tx.review.delete({ where: { id: review.id } });
      await recomputeProductRating(tx, review.productId);
    });

    revalidatePath("/admin/reviews");
    if (review.product?.slug) revalidatePath(`/products/${review.product.slug}`);
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete review.";
    console.error("[reviews] delete failed:", message);
    return { success: false, error: "Failed to delete review." };
  }
}

export interface AdminReviewRow {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  status: "PENDING" | "PUBLISHED" | "REJECTED";
  createdAt: Date;
  productId: string;
  productName: string;
  productSlug: string;
  authorName: string;
  verifiedPurchase: boolean;
}

/**
 * Real reviews for the admin moderation queue, newest first, PENDING first so
 * the work sits at the top. Replaces the read-only mock repository the page
 * used to render.
 */
export async function listAdminReviewsAction(
  page = 1,
  pageSize = 10,
): Promise<{ success: boolean; rows: AdminReviewRow[]; total: number; error?: string }> {
  try {
    const user = await tryGetAuthenticatedUser();
    if (!user || !canModerateReviews(user.roles)) {
      return { success: false, rows: [], total: 0, error: "Not permitted." };
    }

    const [records, total] = await Promise.all([
      prisma.review.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        skip: Math.max(0, (page - 1) * pageSize),
        take: pageSize,
        include: {
          product: { select: { name: true, slug: true } },
          user: { select: { name: true, email: true } },
        },
      }),
      prisma.review.count(),
    ]);

    return {
      success: true,
      total,
      rows: records.map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        status: r.status,
        createdAt: r.createdAt,
        productId: r.productId,
        productName: r.product?.name ?? "Unknown product",
        productSlug: r.product?.slug ?? "",
        authorName: r.user?.name?.trim() || r.user?.email?.split("@")[0] || "Unknown",
        verifiedPurchase: Boolean(r.orderItemId),
      })),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load reviews.";
    console.error("[reviews] admin list failed:", message);
    return { success: false, rows: [], total: 0, error: "Failed to load reviews." };
  }
}

export interface ViewerReviewState {
  signedIn: boolean;
  canReview: boolean;
  alreadyReviewed: boolean;
}

/** What the product page needs to decide between the form and a sign-in prompt. */
export async function getViewerReviewStateAction(productId: string): Promise<ViewerReviewState> {
  const user = await tryGetAuthenticatedUser();
  if (!user) return { signedIn: false, canReview: false, alreadyReviewed: false };

  const existing = await prisma.review.findFirst({
    where: { productId, userId: user.id },
    select: { id: true },
  });

  return {
    signedIn: true,
    canReview: canAuthorReview(user.roles),
    alreadyReviewed: Boolean(existing),
  };
}
