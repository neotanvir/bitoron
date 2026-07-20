import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import { getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { Category } from "@/lib/database";

const PAGE_SIZE = 10;

export default async function AdminCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const result = await repos.categories.findMany({ pagination: { page, pageSize: PAGE_SIZE } });

  const columns: Column<Category>[] = [
    { header: "Name", cell: (category) => <span className="font-medium text-ink-900">{category.name}</span> },
    { header: "Slug", hideOnMobile: true, cell: (category) => <span className="text-ink-500">{category.slug}</span> },
    { header: "Position", align: "right", cell: (category) => category.position },
    {
      header: "",
      align: "right",
      cell: (category) => (
        <ActionMenu
          items={[
            { label: "View in store", href: `/categories/${category.slug}` },
            { label: "Edit", disabled: true },
            { label: "Delete", danger: true, disabled: true },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Categories" description="Organize your catalog into categories." />
      <FilterBar search={<SearchBar placeholder="Search categories…" />} />
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(category) => category.id}
        emptyTitle="No categories found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/categories" />
    </div>
  );
}
