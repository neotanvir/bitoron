import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar, { FilterSelect } from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { Product } from "@/lib/database";

const PAGE_SIZE = 8;

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const [result, brands, categories] = await Promise.all([
    repos.products.query({ pagination: { page, pageSize: PAGE_SIZE } }),
    repos.brands.findMany({ pagination: { page: 1, pageSize: 100 } }),
    repos.categories.findMany({ pagination: { page: 1, pageSize: 100 } }),
  ]);

  const brandName: Record<string, string> = {};
  for (const brand of brands.items) brandName[brand.id] = brand.name;
  const categoryName: Record<string, string> = {};
  for (const category of categories.items) categoryName[category.id] = category.name;

  const columns: Column<Product>[] = [
    {
      header: "Product",
      cell: (product) => (
        <div>
          <p className="font-medium text-ink-900">{product.name}</p>
          <p className="text-xs text-ink-400">
            {product.brandId ? brandName[product.brandId] : "—"}
          </p>
        </div>
      ),
    },
    {
      header: "Category",
      hideOnMobile: true,
      cell: (product) => categoryName[product.categoryId] ?? "—",
    },
    { header: "Price", align: "right", cell: (product) => formatTaka(product.price) },
    {
      header: "Rating",
      align: "right",
      hideOnMobile: true,
      cell: (product) => `${product.ratingAverage} (${product.ratingCount})`,
    },
    {
      header: "Status",
      cell: (product) => (
        <Badge tone={statusTone(product.status)}>{humanizeStatus(product.status)}</Badge>
      ),
    },
    {
      header: "",
      align: "right",
      cell: (product) => (
        <ActionMenu
          items={[
            { label: "View in store", href: `/products/${product.slug}` },
            { label: "Edit", disabled: true },
            { label: "Delete", danger: true, disabled: true },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Products" description="Manage your product catalog." />
      <FilterBar search={<SearchBar placeholder="Search products…" />}>
        <FilterSelect label="Status" options={["Active", "Draft", "Archived", "Out of stock"]} />
      </FilterBar>
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(product) => product.id}
        emptyTitle="No products found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/products" />
    </div>
  );
}
