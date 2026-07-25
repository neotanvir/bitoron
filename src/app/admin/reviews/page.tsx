import { Star } from "lucide-react";
import Link from "next/link";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar, { FilterSelect } from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatDate, getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { Review } from "@/lib/database";

const PAGE_SIZE = 10;

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const [result, products, customers] = await Promise.all([
    repos.reviews.query({ pagination: { page, pageSize: PAGE_SIZE } }),
    repos.products.findMany({ pagination: { page: 1, pageSize: 100 } }),
    repos.users.findMany({ pagination: { page: 1, pageSize: 100 } }),
  ]);

  const productName: Record<string, string> = {};
  const productSlug: Record<string, string> = {};
  for (const product of products.items) {
    productName[product.id] = product.name;
    productSlug[product.id] = product.slug;
  }
  const customerName: Record<string, string> = {};
  for (const customer of customers.items) customerName[customer.id] = customer.name;

  const columns: Column<Review>[] = [
    {
      header: "Product",
      cell: (review) => {
        const slug = productSlug[review.productId];
        const name = productName[review.productId] ?? "Unknown";
        return (
          <div>
            {slug ? (
              <Link
                href={`/products/${slug}`}
                className="font-medium text-ink-900 underline-offset-2 hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              >
                {name}
              </Link>
            ) : (
              <p className="font-medium text-ink-900">{name}</p>
            )}
            <p className="line-clamp-1 text-xs text-ink-400">{review.body}</p>
          </div>
        );
      },
    },
    { header: "Customer", hideOnMobile: true, cell: (review) => customerName[review.userId] ?? "Unknown" },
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
    { header: "Status", cell: (review) => <Badge tone={statusTone(review.status)}>{humanizeStatus(review.status)}</Badge> },
    {
      header: "",
      align: "right",
      cell: () => (
        <ActionMenu
          items={[
            { label: "Approve", disabled: true },
            { label: "Reject", danger: true, disabled: true },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Reviews" description="Moderate customer product reviews." />
      <FilterBar search={<SearchBar placeholder="Search reviews…" />}>
        <FilterSelect label="Status" options={["Pending", "Published", "Rejected"]} />
      </FilterBar>
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(review) => review.id}
        emptyTitle="No reviews found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/reviews" />
    </div>
  );
}
