import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductsAdminClient from "@/components/admin/products/ProductsAdminClient";
import { getAdminProductList, getBrandOptions, getCategoryOptions } from "@/lib/admin/products";
import { parsePageParam } from "@/lib/admin";

const PAGE_SIZE = 8;

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);

  const [result, brands, categories] = await Promise.all([
    getAdminProductList({ page, pageSize: PAGE_SIZE }),
    getBrandOptions(),
    getCategoryOptions(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Products" description="Manage your product catalog." />
      <ProductsAdminClient
        products={result.items}
        categories={categories}
        brands={brands}
        page={result.page}
        pageSize={result.pageSize}
        total={result.total}
      />
    </div>
  );
}
