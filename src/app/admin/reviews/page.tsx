import { Star } from "lucide-react";
import Link from "next/link";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar, { FilterSelect } from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import ReviewModerationActions from "@/components/admin/reviews/ReviewModerationActions";
import { formatDate, parsePageParam } from "@/lib/admin";
import { listAdminReviewsAction, type AdminReviewRow } from "@/app/actions/reviewActions";

const PAGE_SIZE = 10;

/**
 * Review moderation queue.
 *
 * Now backed by real `Review` rows via `listAdminReviewsAction`. It previously
 * rendered `mockReviews` — a deterministic generator over the static catalog
 * (`src/data/catalog/reviews.ts`) exposed through a read-only repository, which
 * is why Approve/Reject were permanently disabled. Those fixtures were never
 * database rows and are no longer read here.
 */
export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const result = await listAdminReviewsAction(page, PAGE_SIZE);

  const columns: Column<AdminReviewRow>[] = [
    {
      header: "Product",
      cell: (review) => (
        <div>
          {review.productSlug ? (
            <Link
              href={`/products/${review.productSlug}`}
              className="font-medium text-ink-900 underline-offset-2 hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              {review.productName}
            </Link>
          ) : (
            <p className="font-medium text-ink-900">{review.productName}</p>
          )}
          <p className="line-clamp-1 text-xs text-ink-400">{review.title || review.body}</p>
        </div>
      ),
    },
    {
      header: "Reviewer",
      hideOnMobile: true,
      cell: (review) => (
        <div>
          <p className="text-ink-900">{review.authorName}</p>
          {review.verifiedPurchase && <p className="text-xs text-ink-400">Verified purchase</p>}
        </div>
      ),
    },
    {
      header: "Rating",
      align: "right",
      cell: (review) => (
        <span className="inline-flex items-center gap-1 font-medium text-ink-900">
          {review.rating}
          <Star className="size-3.5 text-primary-500" fill="currentColor" aria-hidden="true" />
        </span>
      ),
    },
    { header: "Date", hideOnMobile: true, cell: (review) => formatDate(review.createdAt) },
    {
      header: "Status",
      cell: (review) => <Badge tone={statusTone(review.status)}>{humanizeStatus(review.status)}</Badge>,
    },
    {
      header: "",
      align: "right",
      cell: (review) => <ReviewModerationActions reviewId={review.id} status={review.status} />,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Reviews" description="Moderate customer product reviews." />
      <FilterBar search={<SearchBar placeholder="Search reviews…" />}>
        <FilterSelect label="Status" options={["Pending", "Published", "Rejected"]} />
      </FilterBar>
      {result.error && (
        <p role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">
          {result.error}
        </p>
      )}
      <DataTable
        columns={columns}
        rows={result.rows}
        getRowId={(review) => review.id}
        emptyTitle="No reviews yet"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/reviews" />
    </div>
  );
}
