"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, CalendarClock, Pencil } from "lucide-react";
import Badge from "@/components/admin/Badge";
import { HOMEPAGE_SECTION_META, useAdminService, useHomepage } from "@/lib/admin/store";
import type { HomepageSection, HomepageSectionContent } from "@/lib/admin/store";

function contentSummary(content: HomepageSectionContent): string {
  switch (content.type) {
    case "HERO":
      return content.hero.headline || "No headline";
    case "PROMO_BANNERS":
      return `${content.banners.length} banner${content.banners.length === 1 ? "" : "s"}`;
    case "FLASH_SALE":
      return `${content.flashSale.productIds.length} products`;
    case "TRENDING_PRODUCTS":
    case "NEW_ARRIVALS":
    case "BEST_SELLERS":
      return `${content.productIds.length} products`;
    case "FEATURED_CATEGORIES":
      return `${content.categoryIds.length} categories`;
    case "BRAND_SHOWCASE":
      return `${content.brandIds.length} brands`;
    case "FEATURED_COLLECTIONS":
      return `${content.collections.length} collections`;
    case "PROMOTIONAL_BLOCKS":
      return `${content.blocks.length} blocks`;
    case "TESTIMONIALS":
      return `${content.testimonials.length} testimonials`;
    case "NEWSLETTER":
      return content.newsletter.heading || "Newsletter band";
    case "FAQ":
      return `${content.faqs.length} questions`;
  }
}

function isScheduled(section: HomepageSection): boolean {
  return section.schedule.startAt !== null || section.schedule.endAt !== null;
}

export default function HomepageManager() {
  const homepage = useHomepage();
  const service = useAdminService();

  const sections = useMemo(
    () => [...homepage.sections].sort((a, b) => a.position - b.position),
    [homepage.sections],
  );

  const visibleCount = sections.filter((section) => section.enabled).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-500">
        {visibleCount} of {sections.length} sections visible. Reorder, show/hide, or schedule each
        section, then edit its content.
      </p>

      <ul className="flex flex-col gap-3">
        {sections.map((section, index) => {
          const meta = HOMEPAGE_SECTION_META[section.content.type];
          const Icon = meta.icon;
          return (
            <li
              key={section.id}
              className={`flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:flex-row sm:items-center ${
                section.enabled ? "" : "opacity-60"
              }`}
            >
              <div className="flex shrink-0 flex-row gap-1 sm:flex-col">
                <button
                  type="button"
                  onClick={() => service.homepage.move(section.id, "up")}
                  disabled={index === 0}
                  aria-label={`Move ${meta.label} up`}
                  className="flex size-7 items-center justify-center rounded-md text-ink-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-ink-300"
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => service.homepage.move(section.id, "down")}
                  disabled={index === sections.length - 1}
                  aria-label={`Move ${meta.label} down`}
                  className="flex size-7 items-center justify-center rounded-md text-ink-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-ink-300"
                >
                  <ArrowDown className="size-4" aria-hidden="true" />
                </button>
              </div>

              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                <Icon className="size-5" aria-hidden="true" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-ink-900">{section.title}</p>
                  <Badge tone="gray">{meta.label}</Badge>
                  {isScheduled(section) && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                      <CalendarClock className="size-3.5" aria-hidden="true" />
                      Scheduled
                    </span>
                  )}
                </div>
                <p className="truncate text-sm text-ink-500">{contentSummary(section.content)}</p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={section.enabled}
                  aria-label={`${section.enabled ? "Hide" : "Show"} ${meta.label}`}
                  onClick={() => service.homepage.toggle(section.id)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                    section.enabled ? "bg-primary-600" : "bg-gray-200"
                  }`}
                >
                  <span
                    className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${
                      section.enabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>

                <Link
                  href={`/admin/homepage/${section.id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-gray-200 px-3.5 text-sm font-semibold text-ink-800 transition-colors hover:bg-gray-50"
                >
                  <Pencil className="size-4" aria-hidden="true" />
                  Edit
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
