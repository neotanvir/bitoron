import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDate, getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { Coupon } from "@/lib/database";

const PAGE_SIZE = 10;

export default async function AdminCouponsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const result = await repos.coupons.findMany({ pagination: { page, pageSize: PAGE_SIZE } });

  const columns: Column<Coupon>[] = [
    { header: "Code", cell: (coupon) => <span className="font-semibold text-ink-900">{coupon.code}</span> },
    {
      header: "Discount",
      cell: (coupon) => (coupon.type === "PERCENTAGE" ? `${coupon.value}%` : formatTaka(coupon.value)),
    },
    {
      header: "Usage",
      align: "right",
      hideOnMobile: true,
      cell: (coupon) => `${coupon.usageCount}${coupon.usageLimit ? ` / ${coupon.usageLimit}` : ""}`,
    },
    {
      header: "Expires",
      hideOnMobile: true,
      cell: (coupon) => (coupon.expiresAt ? formatDate(coupon.expiresAt) : "Never"),
    },
    {
      header: "Status",
      cell: (coupon) => (
        <Badge tone={coupon.isActive ? "green" : "red"}>{coupon.isActive ? "Active" : "Inactive"}</Badge>
      ),
    },
    {
      header: "",
      align: "right",
      cell: () => (
        <ActionMenu
          items={[
            { label: "Edit", disabled: true },
            { label: "Deactivate", danger: true, disabled: true },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Coupons" description="Discount codes for the storefront." />
      <FilterBar search={<SearchBar placeholder="Search coupons…" />} />
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(coupon) => coupon.id}
        emptyTitle="No coupons found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/coupons" />
    </div>
  );
}
