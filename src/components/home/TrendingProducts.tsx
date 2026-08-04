"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import Container from "@/components/ui/Container";
import SectionHeading from "@/components/ui/SectionHeading";
import ProductCard from "@/components/home/ProductCard";
import { useCanSeeResellerInfo } from "@/lib/auth/resellerAccess";
import type { Product, ProductFilter } from "@/lib/types";

const allFilters: { id: ProductFilter; label: string }[] = [
  { id: "popular", label: "Popular" },
  { id: "best-profit", label: "Best Profit" },
  { id: "new-arrival", label: "New Arrival" },
];

interface TrendingProductsProps {
  products?: Product[];
}

export default function TrendingProducts({ products: initialProducts = [] }: TrendingProductsProps) {
  const canSeeResellerInfo = useCanSeeResellerInfo();
  const [activeFilter, setActiveFilter] = useState<ProductFilter>("popular");
  const scrollerRef = useRef<HTMLUListElement>(null);

  const filters = useMemo(() => {
    return allFilters.filter((f) => f.id !== "best-profit" || canSeeResellerInfo);
  }, [canSeeResellerInfo]);

  const products = useMemo(() => {
    const list = [...initialProducts];
    if (activeFilter === "best-profit") {
      return list.sort((a, b) => b.profit - a.profit);
    }
    if (activeFilter === "new-arrival") {
      return list.reverse();
    }
    return list.sort((a, b) => b.soldCount - a.soldCount);
  }, [activeFilter, initialProducts]);

  function scrollByCard(direction: 1 | -1) {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const card = scroller.querySelector("li");
    const distance = (card?.clientWidth ?? 260) + 24;
    scroller.scrollBy({ left: direction * distance, behavior: "smooth" });
  }

  return (
    <section className="py-14 sm:py-16" aria-labelledby="trending-products-heading">
      <Container>
        <SectionHeading
          title="Trending Products"
          action={
            <Link
              href="/products"
              className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-600 hover:text-primary-700"
            >
              View All Products
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          }
        />

        <div
          role="tablist"
          aria-label="Filter trending products"
          className="mt-5 flex items-center gap-6 border-b border-gray-100"
        >
          {filters.map((filter) => {
            const isActive = filter.id === activeFilter;
            return (
              <button
                key={filter.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveFilter(filter.id)}
                className={`relative -mb-px border-b-2 pb-3 text-sm font-semibold transition-colors ${
                  isActive
                    ? "border-primary-600 text-primary-600"
                    : "border-transparent text-ink-500 hover:text-ink-800"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <div className="relative mt-6">
          <ul
            ref={scrollerRef}
            className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth px-4 pb-2"
          >
            {products.map((product) => (
              <li
                key={product.id}
                className="w-[220px] shrink-0 snap-start sm:w-[240px]"
              >
                <ProductCard product={product} className="h-full" />
              </li>
            ))}
          </ul>

          <div className="pointer-events-none absolute inset-y-0 -right-2 hidden items-center sm:flex lg:-right-4">
            <button
              type="button"
              onClick={() => scrollByCard(1)}
              aria-label="Scroll to next products"
              className="pointer-events-auto flex size-10 items-center justify-center rounded-full border border-gray-100 bg-white text-ink-600 shadow-lg transition-transform hover:scale-105 hover:text-primary-600"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="pointer-events-none absolute inset-y-0 -left-2 hidden items-center sm:flex lg:-left-4">
            <button
              type="button"
              onClick={() => scrollByCard(-1)}
              aria-label="Scroll to previous products"
              className="pointer-events-auto flex size-10 items-center justify-center rounded-full border border-gray-100 bg-white text-ink-600 shadow-lg transition-transform hover:scale-105 hover:text-primary-600"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Container>
    </section>
  );
}
