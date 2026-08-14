import Link from "next/link";
import { ArrowRight, LayoutGrid, Tag } from "lucide-react";
import Container from "@/components/ui/Container";
import SectionHeading from "@/components/ui/SectionHeading";
import ProductImage from "@/components/ui/ProductImage";
import type { FeaturedCategoryDisplayItem } from "@/lib/homepage/featuredCategoriesSettings";

interface TopCategoriesProps {
  title?: string;
  categories: FeaturedCategoryDisplayItem[];
}

export default function TopCategories({ title = "Top Categories", categories }: TopCategoriesProps) {
  if (!categories || categories.length === 0) return null;

  return (
    <section className="py-14 sm:py-16" aria-labelledby="top-categories-heading">
      <Container>
        <SectionHeading
          title={title}
          action={
            <Link
              href="/categories"
              className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-600 hover:text-primary-700"
            >
              View All Categories
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          }
        />

        <ul className="mt-8 flex flex-wrap items-start justify-center gap-x-4 gap-y-8 sm:gap-x-6 lg:gap-x-8">
          {categories.map((category) => (
            <li key={category.id} className="flex w-20 shrink-0 flex-col items-center sm:w-24">
              <Link
                href={`/products?category=${category.slug}`}
                className="group flex flex-col items-center gap-3 text-center"
              >
                {category.imageUrl ? (
                  <ProductImage
                    src={category.imageUrl}
                    alt={category.name}
                    className="size-16 rounded-full ring-1 ring-gray-100 transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-lg"
                    sizes="64px"
                  />
                ) : (
                  <span className="flex size-16 items-center justify-center rounded-full bg-primary-50 text-primary-600 transition-all duration-200 group-hover:-translate-y-1 group-hover:bg-primary-600 group-hover:text-white group-hover:shadow-lg">
                    <Tag className="size-6" aria-hidden="true" />
                  </span>
                )}
                <span className="line-clamp-2 text-xs font-semibold text-ink-700 group-hover:text-primary-600 sm:text-sm">
                  {category.name}
                </span>
              </Link>
            </li>
          ))}

          {/* Show More is ALWAYS rendered as the final tile */}
          <li className="flex w-20 shrink-0 flex-col items-center sm:w-24">
            <Link
              href="/categories"
              className="group flex flex-col items-center gap-3 text-center"
            >
              <span className="flex size-16 items-center justify-center rounded-full bg-gray-100 text-ink-600 transition-all duration-200 group-hover:-translate-y-1 group-hover:bg-primary-600 group-hover:text-white group-hover:shadow-lg">
                <LayoutGrid className="size-6" aria-hidden="true" />
              </span>
              <span className="text-xs font-semibold text-ink-700 group-hover:text-primary-600 sm:text-sm">
                Show More
              </span>
            </Link>
          </li>
        </ul>
      </Container>
    </section>
  );
}
