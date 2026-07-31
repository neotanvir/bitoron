import { notFound, redirect } from "next/navigation";
import { catalogService } from "@/lib/services/catalogService";

export const revalidate = 60;

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const category = await catalogService.getCategoryBySlug(slug);
  if (!category) notFound();
  redirect(`/products?category=${slug}`);
}
