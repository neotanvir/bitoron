"use client";
import {
  HOMEPAGE_SECTION_DEFAULT_PRODUCTS,
  HOMEPAGE_SECTION_MAX_PRODUCTS,
  normalizeProductCount,
} from "@/lib/homepage/productPlacement";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Pencil } from "lucide-react";
import {
  updateHomepageSectionConfigAction,
} from "@/app/actions/admin/homepageActions";
import {
  orderedAllDefinitions,
  type HomepageSectionConfig,
  type HomepageSectionDefinition,
} from "@/lib/homepage/sectionConfigSettings";
import { useToast } from "@/components/ui/ToastProvider";

/** The four product rails — the only sections with a configurable product count. */
const PRODUCT_RAIL_SECTION_IDS = [
  "sec_trending",
  "sec_new_arrivals",
  "sec_featured_products",
  "sec_best_sellers",
];

const GROUP_LABELS: Record<HomepageSectionDefinition["group"], string> = {
  top: "Above the fold",
  rails: "Product rails",
  below: "Below the fold",
};

/** Local id → icon mapping (kept client-side; the registry is server-safe). */
const SECTION_ICONS: Record<string, typeof ArrowUp> = {
  sec_hero: ArrowUp,
  sec_featured_categories: ArrowUp,
  sec_trending: ArrowUp,
  sec_new_arrivals: ArrowUp,
  sec_featured_products: ArrowUp,
  sec_promo_banners: ArrowUp,
  sec_best_sellers: ArrowUp,
  sec_feature_strip: ArrowUp,
  sec_stats: ArrowUp,
  sec_how_it_works: ArrowUp,
  sec_testimonials: ArrowUp,
  sec_cta: ArrowUp,
  sec_trust_badges: ArrowUp,
  sec_flash_sale: ArrowUp,
  sec_featured_collections: ArrowUp,
  sec_brand_showcase: ArrowUp,
  sec_promo_blocks: ArrowUp,
  sec_newsletter: ArrowUp,
  sec_faq: ArrowUp,
};

export default function HomepageManager({
  initialConfig,
}: {
  initialConfig: HomepageSectionConfig;
}) {
  const router = useRouter();
  const { error: toastError } = useToast();
  const [isPending, startTransition] = useTransition();
  const [config, setConfig] = useState(initialConfig);

  const definitions = orderedAllDefinitions(config);
  const renderable = definitions.filter((definition) => definition.renderable);
  const visibleRenderable = renderable.filter(
    (definition) => config.sections[definition.id]?.enabled !== false,
  );

  function saveConfig(next: HomepageSectionConfig) {
    setConfig(next); // optimistic
    startTransition(async () => {
      const res = await updateHomepageSectionConfigAction(next);
      if (!res.success) {
        toastError(res.error);
        setConfig(initialConfig); // revert on failure
        return;
      }
      setConfig(res.config);
      router.refresh();
    });
  }

  function toggle(id: string) {
    const entry = config.sections[id];
    if (!entry) return;
    saveConfig({
      sections: { ...config.sections, [id]: { ...entry, enabled: !entry.enabled } },
    });
  }

  /**
   * Sets how many products one rail shows. Clamped to 1..10 before saving, so a
   * typed value can never raise a rail above the hard cap.
   */
  function setProductCount(id: string, raw: string) {
    const entry = config.sections[id];
    if (!entry) return;
    saveConfig({
      sections: {
        ...config.sections,
        [id]: { ...entry, productCount: normalizeProductCount(raw) },
      },
    });
  }

  function move(id: string, direction: "up" | "down") {
    const ordered = orderedAllDefinitions(config);
    const index = ordered.findIndex((definition) => definition.id === id);
    if (index === -1) return;
    const swapWith = direction === "up" ? index - 1 : index + 1;
    if (swapWith < 0 || swapWith >= ordered.length) return;

    const a = ordered[index];
    const b = ordered[swapWith];
    const entryA = config.sections[a.id];
    const entryB = config.sections[b.id];
    if (!entryA || !entryB) return;

    saveConfig({
      sections: {
        ...config.sections,
        [a.id]: { ...entryA, position: entryB.position },
        [b.id]: { ...entryB, position: entryA.position },
      },
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-500">
        {visibleRenderable.length} of {renderable.length} storefront sections visible. Visibility
        and order are saved to the database and apply to the live homepage immediately.
      </p>

      <ul className={`flex flex-col gap-3 ${isPending ? "opacity-70" : ""}`}>
        {definitions.map((definition, index) => {
          const entry = config.sections[definition.id];
          if (!entry) return null;
          const enabled = entry.enabled;
          const Icon = SECTION_ICONS[definition.id] ?? ArrowUp;
          const displayName = entry.title ?? definition.label;
          return (
            <li
              key={definition.id}
              className={`flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:flex-row sm:items-center ${
                enabled ? "" : "opacity-60"
              }`}
            >
              <div className="flex shrink-0 flex-row gap-1 sm:flex-col">
                <button
                  type="button"
                  onClick={() => move(definition.id, "up")}
                  disabled={index === 0 || isPending}
                  aria-label={`Move ${definition.label} up`}
                  className="flex size-7 items-center justify-center rounded-md text-ink-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-ink-300"
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => move(definition.id, "down")}
                  disabled={index === definitions.length - 1 || isPending}
                  aria-label={`Move ${definition.label} down`}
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
                  <p className="font-semibold text-ink-900">{displayName}</p>
                  <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                    {definition.label}
                  </span>
                  {!definition.renderable && (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                      No frontend renderer yet
                    </span>
                  )}
                  {entry.title && definition.supportsTitle && (
                    <span className="text-xs text-ink-400">Custom heading</span>
                  )}
                </div>
                <p className="truncate text-sm text-ink-500">
                  {definition.renderable
                    ? `${GROUP_LABELS[definition.group]} — ${enabled ? "shown on the homepage" : "hidden from the homepage"}`
                    : "Settings are saved but this section is not rendered on the storefront yet."}
                </p>
              </div>

              <div className="flex items-center gap-3">
                {/* Product count — only the four product rails have one. Membership
                    itself is edited on each product, not here. */}
                {PRODUCT_RAIL_SECTION_IDS.includes(definition.id) && (
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-600">
                    Products
                    <input
                      type="number"
                      min={1}
                      max={HOMEPAGE_SECTION_MAX_PRODUCTS}
                      value={entry.productCount ?? HOMEPAGE_SECTION_DEFAULT_PRODUCTS}
                      disabled={isPending}
                      aria-label={`${definition.label} product count`}
                      onChange={(event) => setProductCount(definition.id, event.target.value)}
                      className="h-8 w-16 rounded border border-gray-200 px-2 text-right font-mono text-xs disabled:cursor-not-allowed disabled:bg-gray-50"
                    />
                  </label>
                )}

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`${enabled ? "Hide" : "Show"} ${definition.label}`}
                  onClick={() => toggle(definition.id)}
                  disabled={isPending}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                    enabled ? "bg-primary-600" : "bg-gray-200"
                  }`}
                >
                  <span
                    className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${
                      enabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>

                <Link
                  href={`/admin/homepage/${definition.id}`}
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
