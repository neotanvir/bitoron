import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import { getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { Brand } from "@/lib/database";

const PAGE_SIZE = 10;

export default async function AdminBrandsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const result = await repos.brands.findMany({ pagination: { page, pageSize: PAGE_SIZE } });

  const columns: Column<Brand>[] = [
    { header: "Name", cell: (brand) => <span className="font-medium text-ink-900">{brand.name}</span> },
    { header: "Slug", hideOnMobile: true, cell: (brand) => <span className="text-ink-500">{brand.slug}</span> },
    {
      header: "",
      align: "right",
      cell: () => (
        <ActionMenu
          items={[
            { label: "Edit", disabled: true },
            { label: "Delete", danger: true, disabled: true },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Brands" description="Manage the brands you stock." />
      <FilterBar search={<SearchBar placeholder="Search brands…" />} />
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(brand) => brand.id}
        emptyTitle="No brands found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/brands" />
    </div>
  );
}
