import { notFound, redirect } from "next/navigation";
import { catalogCategories } from "@/data/catalog";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return catalogCategories.map((category) => ({ slug: category.slug }));
}

/**
 * Category pages reuse the main product listing's category filter rather than
 * duplicating listing logic — `/categories/<slug>` resolves to
 * `/products?category=<slug>`.
 */
export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const exists = catalogCategories.some((category) => category.slug === slug);
  if (!exists) notFound();
  redirect(`/products?category=${slug}`);
}
