import EditProductClient from "@/components/admin/products/EditProductClient";
import {
  getAdminProductDetailAction,
  getAdminCategoriesAction,
  getAdminBrandsAction,
} from "@/app/actions/admin/catalogActions";
import { notFound } from "next/navigation";

export default async function EditAdminProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [productRes, categoriesRes, brandsRes] = await Promise.all([
    getAdminProductDetailAction(id),
    getAdminCategoriesAction(),
    getAdminBrandsAction(),
  ]);

  const product = productRes.product;
  if (!product) {
    notFound();
  }

  return (
    <EditProductClient
      product={product}
      categories={categoriesRes.categories.map((c) => ({ id: c.id, name: c.name }))}
      brands={brandsRes.brands.map((b) => ({ id: b.id, name: b.name }))}
    />
  );
}
