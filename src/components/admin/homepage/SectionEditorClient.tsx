"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import Button from "@/components/ui/Button";
import { SelectField, TextField, ToggleField } from "@/components/admin/form";
import SectionContentEditor from "@/components/admin/homepage/SectionContentEditor";
import {
  HOMEPAGE_SECTION_META,
  useAdminHydrated,
  useAdminService,
  useBrands,
  useHomepageSection,
  useProducts,
} from "@/lib/admin/store";
import type { HomepageSection } from "@/lib/admin/store";
import { updateFeaturedCategoriesConfigAction } from "@/app/actions/admin/homepageActions";
import { normalizeCategoryCount } from "@/lib/homepage/categoryCount";
import type { FeaturedCategoriesConfig } from "@/lib/homepage/featuredCategoriesSettings";
import { useToast } from "@/components/ui/ToastProvider";

import PromoBannersEditor from "@/components/admin/homepage/PromoBannersEditor";
import StatsEditor from "@/components/admin/homepage/StatsEditor";
import TestimonialsEditor from "@/components/admin/homepage/TestimonialsEditor";
import type {
  PromoBannersConfig,
  HomepageStatsConfig,
  TestimonialsConfig,
} from "@/lib/homepage/cmsSettings";

interface RealCategoryOption {
  id: string;
  name: string;
}

interface SectionEditorClientProps {
  id: string;
  realCategories?: RealCategoryOption[];
  initialFeaturedConfig?: FeaturedCategoriesConfig | null;
  initialPromoBannersConfig?: PromoBannersConfig | null;
  initialHomepageStatsConfig?: HomepageStatsConfig | null;
  initialTestimonialsConfig?: TestimonialsConfig | null;
}

const COUNT_OPTIONS = [4, 5, 6, 7, 8, 9, 10, 11, 12].map((num) => ({
  value: String(num),
  label: `${num} Categories`,
}));

export default function SectionEditorClient({
  id,
  realCategories = [],
  initialFeaturedConfig,
  initialPromoBannersConfig,
  initialHomepageStatsConfig,
  initialTestimonialsConfig,
}: SectionEditorClientProps) {
  const router = useRouter();
  const section = useHomepageSection(id);
  const hydrated = useAdminHydrated();
  const service = useAdminService();
  const products = useProducts();
  const brands = useBrands();
  const { success, error: toastError } = useToast();

  const [draft, setDraft] = useState<HomepageSection | null>(null);
  const [itemCount, setItemCount] = useState<number>(
    initialFeaturedConfig?.itemCount ? normalizeCategoryCount(initialFeaturedConfig.itemCount) : 8,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Initialize the editable copy from real active categories ONLY
  useEffect(() => {
    if (hydrated && section && !draft) {
      let initialSection = section;
      if (
        id === "sec_featured_categories" &&
        initialFeaturedConfig &&
        section.content.type === "FEATURED_CATEGORIES"
      ) {
        const count = normalizeCategoryCount(initialFeaturedConfig.itemCount);
        setItemCount(count);

        // Filter initial categoryIds against active real categories ONLY
        const activeSet = new Set(realCategories.map((c) => c.id));
        const validConfigIds = initialFeaturedConfig.categoryIds.filter((catId) =>
          activeSet.has(catId),
        );

        // Auto-pad missing active categories up to count if any were invalid/deleted
        if (validConfigIds.length < count) {
          for (const cat of realCategories) {
            if (validConfigIds.length >= count) break;
            if (!validConfigIds.includes(cat.id)) {
              validConfigIds.push(cat.id);
            }
          }
        }

        initialSection = {
          ...section,
          title: initialFeaturedConfig.title || section.title,
          subtitle: initialFeaturedConfig.subtitle || section.subtitle,
          enabled: initialFeaturedConfig.enabled ?? section.enabled,
          content: {
            type: "FEATURED_CATEGORIES",
            categoryIds: validConfigIds.slice(0, count),
          },
        };
      }
      setDraft(initialSection);
    }
  }, [hydrated, section, draft, id, initialFeaturedConfig, realCategories]);

  const productOptions = useMemo(
    () => products.map((p) => ({ id: p.id, label: p.name, sublabel: p.sku })),
    [products],
  );

  const categoryOptions = useMemo(() => {
    if (realCategories.length > 0) {
      return realCategories.map((c) => ({ id: c.id, label: c.name }));
    }
    return [];
  }, [realCategories]);

  const brandOptions = useMemo(() => brands.map((b) => ({ id: b.id, label: b.name })), [brands]);

  if (!hydrated || !draft) {
    if (hydrated && !section) {
      return (
        <div className="flex flex-col gap-4 py-10">
          <p className="text-sm text-ink-600">This section could not be found.</p>
          <Link href="/admin/homepage" className="text-sm font-semibold text-primary-600">
            Back to Homepage
          </Link>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2 py-16 text-ink-400">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        <span>Loading section…</span>
      </div>
    );
  }

  const meta = HOMEPAGE_SECTION_META[draft.content.type];

  function patch(update: Partial<HomepageSection>) {
    setErrorMessage(null);
    setDraft((current) => (current ? { ...current, ...update } : current));
  }

  async function save() {
    if (!draft) return;
    setErrorMessage(null);

    if (draft.content.type === "FEATURED_CATEGORIES") {
      const categoryIds = draft.content.categoryIds;
      if (!Array.isArray(categoryIds) || categoryIds.length !== itemCount) {
        const msg = `Please select exactly ${itemCount} categories for the homepage (currently selected: ${categoryIds.length}).`;
        setErrorMessage(msg);
        toastError(msg);
        return;
      }

      setSaving(true);
      const res = await updateFeaturedCategoriesConfigAction({
        title: draft.title,
        subtitle: draft.subtitle,
        enabled: draft.enabled,
        itemCount,
        categoryIds,
      });
      setSaving(false);

      if (!res.success) {
        setErrorMessage(res.error);
        toastError(res.error);
        return;
      }

      // Sync mock store as well for admin UI consistency
      service.homepage.save(
        draft.id,
        {
          title: draft.title,
          subtitle: draft.subtitle,
          enabled: draft.enabled,
          schedule: draft.schedule,
        },
        draft.content,
      );

      success("Featured categories updated successfully.");
      router.push("/admin/homepage");
      return;
    }

    service.homepage.save(
      draft.id,
      {
        title: draft.title,
        subtitle: draft.subtitle,
        enabled: draft.enabled,
        schedule: draft.schedule,
      },
      draft.content,
    );
    success("Section updated successfully.");
    router.push("/admin/homepage");
  }

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/admin/homepage"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-primary-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Homepage
      </Link>

      <AdminPageHeader title={`Edit: ${meta.label}`} description={meta.description} />

      {errorMessage && (
        <div role="alert" className="rounded-xl bg-accent-500/10 p-4 text-sm font-medium text-accent-500">
          {errorMessage}
        </div>
      )}

      <section className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6">
        <h2 className="text-sm font-bold text-ink-900">Section settings</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Heading"
            value={draft.title}
            onChange={(title) => patch({ title })}
            hint="Shown as the section title on the storefront."
          />
          <TextField
            label="Subheading"
            value={draft.subtitle}
            onChange={(subtitle) => patch({ subtitle })}
          />
        </div>

        {draft.content.type === "FEATURED_CATEGORIES" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Number of categories to show"
              value={String(itemCount)}
              onChange={(val) => {
                setErrorMessage(null);
                setItemCount(normalizeCategoryCount(val));
              }}
              options={COUNT_OPTIONS}
              hint="Admin controls quantity (4–12). Default is 8."
            />
          </div>
        )}

        <ToggleField
          label="Visible on homepage"
          hint="Hidden sections stay configured but aren't rendered."
          checked={draft.enabled}
          onChange={(enabled) => patch({ enabled })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Schedule start"
            type="date"
            value={draft.schedule.startAt ?? ""}
            onChange={(startAt) =>
              patch({ schedule: { ...draft.schedule, startAt: startAt || null } })
            }
            hint="Optional — when the section starts showing."
          />
          <TextField
            label="Schedule end"
            type="date"
            value={draft.schedule.endAt ?? ""}
            onChange={(endAt) => patch({ schedule: { ...draft.schedule, endAt: endAt || null } })}
            hint="Optional — when it stops showing."
          />
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6">
        <h2 className="text-sm font-bold text-ink-900">Content</h2>
        {id === "sec_promo_banners" || draft.content.type === "PROMO_BANNERS" ? (
          <PromoBannersEditor
            initialConfig={
              initialPromoBannersConfig || {
                banners: [
                  {
                    id: "banner-1",
                    title: "Electronics Sale",
                    desktopImageUrl: "/banners/electronics-sale.svg",
                    mobileImageUrl: "/banners/electronics-sale.svg",
                    href: "/products?category=electronics",
                    enabled: true,
                    position: 1,
                  },
                ],
              }
            }
          />
        ) : id === "sec_stats" ? (
          <StatsEditor
            initialConfig={
              initialHomepageStatsConfig || {
                stats: [
                  { id: "s1", title: "Active Resellers", value: "10,000+", iconName: "Users", enabled: true, position: 1 },
                ],
              }
            }
          />
        ) : id === "sec_testimonials" || draft.content.type === "TESTIMONIALS" ? (
          <TestimonialsEditor
            initialConfig={
              initialTestimonialsConfig || {
                testimonials: [
                  {
                    id: "t1",
                    name: "Tanvir Ahmed",
                    role: "Top Reseller Partner",
                    quote: "Bitoron.bd changed my life! I started with zero investment and now earn ৳50,000+ monthly.",
                    avatarUrl: "",
                    rating: 5,
                    verified: true,
                    enabled: true,
                    position: 1,
                  },
                ],
              }
            }
          />
        ) : (
          <>
            {draft.content.type === "FEATURED_CATEGORIES" && (
              <p className="text-xs font-semibold text-primary-600">
                Note: Exactly {itemCount} categories must be selected for your configured count. (Currently selected: {draft.content.categoryIds.length})
              </p>
            )}
            <SectionContentEditor
              content={draft.content}
              onChange={(content) => patch({ content })}
              productOptions={productOptions}
              categoryOptions={categoryOptions}
              brandOptions={brandOptions}
            />
          </>
        )}
      </section>

      <div className="flex justify-end gap-3 border-t border-gray-100 pt-5">
        <Link
          href="/admin/homepage"
          className="inline-flex h-11 items-center justify-center rounded-full border border-gray-200 px-5 text-sm font-semibold text-ink-800 transition-colors hover:bg-gray-50"
        >
          Cancel
        </Link>
        <Button onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save Section"}
        </Button>
      </div>
    </div>
  );
}
