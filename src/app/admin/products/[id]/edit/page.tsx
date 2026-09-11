import EditProductClient from "@/components/admin/products/EditProductClient";
import {
  getAdminProductDetailAction,
  getAdminCategoriesAction,
  getAdminBrandsAction,
} from "@/app/actions/admin/catalogActions";
import { notFound } from "next/navigation";
import { getProductPlacements } from "@/lib/services/homepagePlacementQueries";

export default async function EditAdminProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [productRes, categoriesRes, brandsRes, placements] = await Promise.all([
    getAdminProductDetailAction(id),
    getAdminCategoriesAction(),
    getAdminBrandsAction(),
    getProductPlacements(id),
  ]);

  const product = productRes.product;
  if (!product) {
    notFound();
  }

  return (
    <EditProductClient
      product={product}
      placements={placements}
      categories={categoriesRes.categories.map((c) => ({ id: c.id, name: c.name }))}
      brands={brandsRes.brands.map((b) => ({ id: b.id, name: b.name }))}
    />
  );
}
