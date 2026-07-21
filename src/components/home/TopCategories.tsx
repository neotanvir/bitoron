import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Container from "@/components/ui/Container";
import SectionHeading from "@/components/ui/SectionHeading";
import ProductImage from "@/components/ui/ProductImage";
import { topCategories } from "@/data/navigation";

export default function TopCategories() {
  return (
    <section className="py-14 sm:py-16" aria-labelledby="top-categories-heading">
      <Container>
        <SectionHeading
          title="Top Categories"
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

        <ul className="mt-8 grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-5 lg:grid-cols-9">
          {topCategories.map((category) => (
            <li key={category.name}>
              <Link
                href={category.href}
                className="group flex flex-col items-center gap-3 text-center"
              >
                {category.image ? (
                  <ProductImage
                    src={category.image}
                    alt=""
                    className="size-16 rounded-full ring-1 ring-gray-100 transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-lg"
                    sizes="64px"
                  />
                ) : (
                  <span className="flex size-16 items-center justify-center rounded-full bg-primary-50 text-primary-600 transition-all duration-200 group-hover:-translate-y-1 group-hover:bg-primary-600 group-hover:text-white group-hover:shadow-lg">
                    <category.icon className="size-6" aria-hidden="true" />
                  </span>
                )}
                <span className="text-xs font-semibold text-ink-700 group-hover:text-primary-600 sm:text-sm">
                  {category.name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
