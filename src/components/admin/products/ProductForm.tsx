"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import { TextField, TextareaField, SelectField } from "@/components/admin/form";
import ProductImageUploader from "@/components/admin/products/ProductImageUploader";
import { formatTaka } from "@/lib/format";
import { PRODUCT_STATUS_OPTIONS, productFormToInput, slugify } from "@/lib/admin/products";
import type { BrandOption, CategoryOption, ProductFormValues } from "@/lib/admin/products";
import type { ProductInput } from "@/lib/admin/store";
import type { ProductStatus } from "@/lib/database";

interface ProductFormProps {
  initialValues: ProductFormValues;
  brands: BrandOption[];
  categories: CategoryOption[];
  submitLabel: string;
  cancelHref: string;
  onSubmit: (input: ProductInput) => void;
}

type FieldErrors = Partial<Record<"name" | "slug" | "categoryId", string>>;

/**
 * Reusable create/edit product form. Presentational: it validates locally and
 * hands a typed `ProductInput` to `onSubmit` — the container decides whether
 * that means "create" or "update" and where to navigate afterwards.
 */
export default function ProductForm({
  initialValues,
  brands,
  categories,
  submitLabel,
  cancelHref,
  onSubmit,
}: ProductFormProps) {
  const [values, setValues] = useState<ProductFormValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const slugTouched = useRef(initialValues.slug !== "");

  function patch(update: Partial<ProductFormValues>) {
    setValues((current) => ({ ...current, ...update }));
  }

  function handleNameChange(name: string) {
    if (slugTouched.current) patch({ name });
    else patch({ name, slug: slugify(name) });
  }

  function handleSlugChange(slug: string) {
    slugTouched.current = true;
    patch({ slug });
  }

  const cost = Number(values.costPrice) || 0;
  const price = Number(values.sellingPrice) || 0;
  const profit = price - cost;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: FieldErrors = {};
    if (!values.name.trim()) nextErrors.name = "Name is required";
    if (!values.slug.trim()) nextErrors.slug = "Slug is required";
    if (!values.categoryId) nextErrors.categoryId = "Category is required";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    onSubmit(productFormToInput(values));
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-8">
      <section className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Name"
          required
          value={values.name}
          onChange={handleNameChange}
          error={errors.name}
          autoFocus
        />
        <TextField
          label="Slug"
          required
          mono
          value={values.slug}
          onChange={handleSlugChange}
          error={errors.slug}
          hint="Auto-filled from name — edit if needed."
        />
        <TextField
          label="SKU"
          mono
          value={values.sku}
          onChange={(sku) => patch({ sku })}
        />
        <TextField
          label="Barcode"
          mono
          value={values.barcode}
          onChange={(barcode) => patch({ barcode })}
          hint="EAN/UPC for scanning."
        />
        <SelectField
          label="Brand"
          value={values.brandId}
          onChange={(brandId) => patch({ brandId })}
          placeholder="No brand"
          options={brands.map((brand) => ({ value: brand.id, label: brand.name }))}
        />
        <SelectField
          label="Category"
          required
          value={values.categoryId}
          onChange={(categoryId) => patch({ categoryId })}
          placeholder="Select a category"
          error={errors.categoryId}
          options={categories.map((category) => ({ value: category.id, label: category.name }))}
        />
        <SelectField
          label="Status"
          value={values.status}
          onChange={(status) => patch({ status: status as ProductStatus })}
          options={PRODUCT_STATUS_OPTIONS.map((option) => ({
            value: option.value,
            label: option.label,
          }))}
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Cost Price (৳)"
          type="number"
          min={0}
          value={values.costPrice}
          onChange={(costPrice) => patch({ costPrice })}
        />
        <TextField
          label="Selling Price (৳)"
          type="number"
          min={0}
          value={values.sellingPrice}
          onChange={(sellingPrice) => patch({ sellingPrice })}
        />
        <TextField
          label="Compare-at Price (৳)"
          type="number"
          min={0}
          value={values.compareAtPrice}
          onChange={(compareAtPrice) => patch({ compareAtPrice })}
          hint="Original price shown struck-through."
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-ink-800">Reseller Profit</span>
          <p className="flex h-11 items-center rounded-lg bg-gray-50 px-3 text-sm font-semibold text-success-600">
            {formatTaka(profit)}
          </p>
          <p className="text-xs text-ink-400">Selling price − cost price.</p>
        </div>
        <TextField
          label="Stock"
          type="number"
          min={0}
          value={values.stock}
          onChange={(stock) => patch({ stock })}
        />
        <TextField
          label="Reserved Stock"
          type="number"
          min={0}
          value={values.reservedStock}
          onChange={(reservedStock) => patch({ reservedStock })}
          hint="Held for pending orders."
        />
        <TextField
          label="Reorder Level"
          type="number"
          min={0}
          value={values.reorderLevel}
          onChange={(reorderLevel) => patch({ reorderLevel })}
          hint="Low-stock alert threshold."
        />
      </section>

      {/* Physical + tags */}
      <section className="grid gap-4 sm:grid-cols-4">
        <TextField
          label="Weight (g)"
          type="number"
          min={0}
          value={values.weight}
          onChange={(weight) => patch({ weight })}
        />
        <TextField
          label="Length (cm)"
          type="number"
          min={0}
          value={values.length}
          onChange={(length) => patch({ length })}
        />
        <TextField
          label="Width (cm)"
          type="number"
          min={0}
          value={values.width}
          onChange={(width) => patch({ width })}
        />
        <TextField
          label="Height (cm)"
          type="number"
          min={0}
          value={values.height}
          onChange={(height) => patch({ height })}
        />
        <div className="sm:col-span-4">
          <TextField
            label="Tags"
            value={values.tags}
            onChange={(tags) => patch({ tags })}
            hint="Comma-separated, e.g. “new, trending, summer”."
          />
        </div>
      </section>

      <section>
        <ProductImageUploader images={values.images} onChange={(images) => patch({ images })} />
      </section>

      <section>
        <TextareaField
          label="Description"
          value={values.description}
          onChange={(description) => patch({ description })}
          rows={5}
          placeholder="What makes this product sell…"
        />
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
        <h3 className="text-sm font-bold text-ink-900">SEO</h3>
        <TextField
          label="SEO Title"
          value={values.seoTitle}
          onChange={(seoTitle) => patch({ seoTitle })}
        />
        <TextareaField
          label="SEO Description"
          value={values.seoDescription}
          onChange={(seoDescription) => patch({ seoDescription })}
          rows={3}
        />
      </section>

      <div className="flex justify-end gap-3 border-t border-gray-100 pt-5">
        <Link
          href={cancelHref}
          className="inline-flex h-11 items-center justify-center rounded-full border border-gray-200 px-5 text-sm font-semibold text-ink-800 transition-colors hover:bg-gray-50"
        >
          Cancel
        </Link>
        <Button type="submit">{submitLabel}</Button>
      </div>
    </form>
  );
}
