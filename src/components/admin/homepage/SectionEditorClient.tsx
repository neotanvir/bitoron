"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import Button from "@/components/ui/Button";
import { TextField, ToggleField } from "@/components/admin/form";
import SectionContentEditor from "@/components/admin/homepage/SectionContentEditor";
import {
  HOMEPAGE_SECTION_META,
  useAdminHydrated,
  useAdminService,
  useBrands,
  useCategories,
  useHomepageSection,
  useProducts,
} from "@/lib/admin/store";
import type { HomepageSection } from "@/lib/admin/store";

export default function SectionEditorClient({ id }: { id: string }) {
  const router = useRouter();
  const section = useHomepageSection(id);
  const hydrated = useAdminHydrated();
  const service = useAdminService();
  const products = useProducts();
  const categories = useCategories();
  const brands = useBrands();

  const [draft, setDraft] = useState<HomepageSection | null>(null);

  // Initialize the editable copy from the current (hydrated) section.
  useEffect(() => {
    if (hydrated && section && !draft) setDraft(section);
  }, [hydrated, section, draft]);

  const productOptions = useMemo(
    () => products.map((p) => ({ id: p.id, label: p.name, sublabel: p.sku })),
    [products],
  );
  const categoryOptions = useMemo(
    () => categories.map((c) => ({ id: c.id, label: c.name })),
    [categories],
  );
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
    setDraft((current) => (current ? { ...current, ...update } : current));
  }

  function save() {
    if (!draft) return;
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
        <SectionContentEditor
          content={draft.content}
          onChange={(content) => patch({ content })}
          productOptions={productOptions}
          categoryOptions={categoryOptions}
          brandOptions={brandOptions}
        />
      </section>

      <div className="flex justify-end gap-3 border-t border-gray-100 pt-5">
        <Link
          href="/admin/homepage"
          className="inline-flex h-11 items-center justify-center rounded-full border border-gray-200 px-5 text-sm font-semibold text-ink-800 transition-colors hover:bg-gray-50"
        >
          Cancel
        </Link>
        <Button onClick={save}>Save Section</Button>
      </div>
    </div>
  );
}
