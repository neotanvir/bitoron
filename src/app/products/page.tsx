import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import Breadcrumb from "@/components/ui/Breadcrumb";
import ProductsExplorer from "@/components/products/ProductsExplorer";
import { allProducts } from "@/data/products";

export const metadata: Metadata = {
  title: "Products | Bitoron.bd",
  description:
    "Browse the full Bitoron.bd catalog — thousands of products across electronics, beauty, fashion, home, health, and sports, ready to resell at high profit.",
};

export default function ProductsPage() {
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

        <ProductsExplorer products={allProducts} />
      </Container>
    </div>
  );
}
