import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Container from "@/components/ui/Container";
import PageHeader from "@/components/layout/PageHeader";
import ProductImage from "@/components/ui/ProductImage";
import { catalogService } from "@/lib/services/catalogService";

// Categories change infrequently — a 60-second ISR window avoids a full
// server render on every request while staying close to up-to-date.
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Categories | Bitoron.bd",
  description:
    "Browse Bitoron.bd product categories — electronics, beauty, fashion, home, health, sports, baby, books, and automotive.",
};

export default async function CategoriesPage() {
  const categories = await catalogService.getAllCategories();

  return (
    <div className="pb-12">
      <PageHeader
        title="Shop by Category"
        description="Find your next best-seller across curated categories."
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Categories" }]}
      />

      <Container className="mt-8">
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <li key={category.id}>
              <Link
                href={`/categories/${category.slug}`}
                className="group flex h-full items-center gap-4 rounded-2xl border border-gray-100 bg-white p-5 transition-shadow hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              >
                <ProductImage
                  src={category.imageUrl || `/categories/${category.slug}.svg`}
                  alt=""
                  className="size-16 shrink-0 rounded-xl bg-gray-50"
                  sizes="64px"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-bold text-ink-900">{category.name}</h2>
                    <ArrowRight
                      className="size-4 shrink-0 text-ink-300 transition-colors group-hover:text-primary-600"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-ink-500">{category.description || "Browse product catalog"}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </div>
  );
}
