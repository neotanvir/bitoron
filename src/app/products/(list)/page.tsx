import type { Metadata } from "next";
import { Suspense } from "react";
import Container from "@/components/ui/Container";
import Breadcrumb from "@/components/ui/Breadcrumb";
import ProductsExplorer from "@/components/products/ProductsExplorer";
import ProductGridSkeleton from "@/components/products/ProductGridSkeleton";
import { storefrontProductService } from "@/lib/services/storefrontProductService";
import { tryGetAuthenticatedUser } from "@/lib/auth/serverAuth";
import { isResellerVisibleRole } from "@/lib/auth/resellerRoles";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Products | Bitoron.bd",
  description:
    "Browse the full Bitoron.bd catalog — thousands of products across electronics, beauty, fashion, home, health, and sports, ready to resell at high profit.",
};

export default async function ProductsPage() {
  const identity = await tryGetAuthenticatedUser();
  const viewerIsReseller = isResellerVisibleRole(identity?.roles ?? []);
  const products = await storefrontProductService.getAllProducts(viewerIsReseller);

  return (
    <div className="py-8 sm:py-10">
      <Container className="flex flex-col gap-6">
        <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Products" }]} />

        <div>
          <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">Products</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-500">
            Browse the full Bitoron.bd catalog and find your next best-seller — filter by
            category, brand, price, and rating to build your reseller lineup.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
              <div className="hidden lg:block" />
              <ProductGridSkeleton />
            </div>
          }
        >
          <ProductsExplorer products={products} />
        </Suspense>
      </Container>
    </div>
  );
}
