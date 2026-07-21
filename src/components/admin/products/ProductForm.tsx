"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import ProductImageUploader from "@/components/admin/products/ProductImageUploader";
import { formatTaka } from "@/lib/format";
import { PRODUCT_STATUS_OPTIONS, slugify } from "@/lib/admin/products";
import type { BrandOption, CategoryOption, ProductFormValues } from "@/lib/admin/products";
import type { ProductStatus } from "@/lib/database";

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
  error?: string;
}

function SelectField({ label, value, onChange, options, placeholder, required, error }: SelectFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink-800">
        {label}
        {required && <span className="text-accent-500"> *</span>}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        className={`h-11 rounded-lg border bg-white px-3 text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${error ? "border-accent-500" : "border-gray-200"}`}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && <p className="text-xs font-medium text-accent-500">{error}</p>}
    </div>
  );
}

interface TextareaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
}

function TextareaField({ label, value, onChange, rows = 4, placeholder }: TextareaFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink-800">
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      />
    </div>
  );
}

interface ProductFormProps {
  initialValues: ProductFormValues;
  brands: BrandOption[];
  categories: CategoryOption[];
  submitLabel: string;
  cancelHref: string;
}

/**
 * Reusable create/edit form. UI-only: submitting validates locally and stops
 * there — there is no repository mutation to call yet (mock repositories
 * reject create/update, matching the "no CRUD persistence" scope of this
 * milestone).
 */
export default function ProductForm({
  initialValues,
  brands,
  categories,
  submitLabel,
  cancelHref,
}: ProductFormProps) {
  const [values, setValues] = useState<ProductFormValues>(initialValues);
  const [errors, setErrors] = useState<Partial<Record<"name" | "slug" | "categoryId", string>>>({});
  const slugTouched = useRef(initialValues.slug !== "");

  function patch(update: Partial<ProductFormValues>) {
    setValues((current) => ({ ...current, ...update }));
  }

  function handleNameChange(name: string) {
    if (slugTouched.current) {
      patch({ name });
    } else {
      patch({ name, slug: slugify(name) });
    }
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
    const nextErrors: typeof errors = {};
    if (!values.name.trim()) nextErrors.name = "Name is required";
    if (!values.slug.trim()) nextErrors.slug = "Slug is required";
    if (!values.categoryId) nextErrors.categoryId = "Category is required";
    setErrors(nextErrors);
    // No repository call: this milestone is UI-only (see component doc comment).
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-8">
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="product-name" className="text-sm font-medium text-ink-800">
            Name<span className="text-accent-500"> *</span>
          </label>
          <input
            id="product-name"
            value={values.name}
            onChange={(event) => handleNameChange(event.target.value)}
            aria-invalid={errors.name ? true : undefined}
            className={`h-11 rounded-lg border bg-white px-3 text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${errors.name ? "border-accent-500" : "border-gray-200"}`}
          />
          {errors.name && <p className="text-xs font-medium text-accent-500">{errors.name}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="product-slug" className="text-sm font-medium text-ink-800">
            Slug<span className="text-accent-500"> *</span>
          </label>
          <input
            id="product-slug"
            value={values.slug}
            onChange={(event) => handleSlugChange(event.target.value)}
            aria-invalid={errors.slug ? true : undefined}
            className={`h-11 rounded-lg border bg-white px-3 font-mono text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${errors.slug ? "border-accent-500" : "border-gray-200"}`}
          />
          {errors.slug ? (
            <p className="text-xs font-medium text-accent-500">{errors.slug}</p>
          ) : (
            <p className="text-xs text-ink-400">Auto-filled from name — edit if needed.</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="product-sku" className="text-sm font-medium text-ink-800">
            SKU
          </label>
          <input
            id="product-sku"
            value={values.sku}
            onChange={(event) => patch({ sku: event.target.value })}
            className="h-11 rounded-lg border border-gray-200 bg-white px-3 font-mono text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
        </div>

        <SelectField
          label="Brand"
          value={values.brandId}
          onChange={(brandId) => patch({ brandId })}
          placeholder="No brand"
          options={brands.map((brand) => ({ value: brand.id, label: brand.name }))}
        />

        <SelectField
          label="Category"
          value={values.categoryId}
          onChange={(categoryId) => patch({ categoryId })}
          placeholder="Select a category"
          required
          error={errors.categoryId}
          options={categories.map((category) => ({ value: category.id, label: category.name }))}
        />

        <SelectField
          label="Status"
          value={values.status}
          onChange={(status) => patch({ status: status as ProductStatus })}
          options={PRODUCT_STATUS_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="product-cost" className="text-sm font-medium text-ink-800">
            Cost Price (৳)
          </label>
          <input
            id="product-cost"
            type="number"
            inputMode="decimal"
            min={0}
            value={values.costPrice}
            onChange={(event) => patch({ costPrice: event.target.value })}
            className="h-11 rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="product-price" className="text-sm font-medium text-ink-800">
            Selling Price (৳)
          </label>
          <input
            id="product-price"
            type="number"
            inputMode="decimal"
            min={0}
            value={values.sellingPrice}
            onChange={(event) => patch({ sellingPrice: event.target.value })}
            className="h-11 rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-ink-800">Reseller Profit</span>
          <p className="flex h-11 items-center rounded-lg bg-gray-50 px-3 text-sm font-semibold text-success-600">
            {formatTaka(profit)}
          </p>
          <p className="text-xs text-ink-400">Selling price − cost price, computed automatically.</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="product-stock" className="text-sm font-medium text-ink-800">
            Stock
          </label>
          <input
            id="product-stock"
            type="number"
            inputMode="numeric"
            min={0}
            value={values.stock}
            onChange={(event) => patch({ stock: event.target.value })}
            className="h-11 rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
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
        <div>
          <h3 className="text-sm font-bold text-ink-900">SEO</h3>
          <p className="text-xs text-ink-400">
            Not connected to the catalog yet — preview only (see future Prisma
            integration notes in the changelog).
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="product-seo-title" className="text-sm font-medium text-ink-800">
            SEO Title
          </label>
          <input
            id="product-seo-title"
            value={values.seoTitle}
            onChange={(event) => patch({ seoTitle: event.target.value })}
            className="h-11 rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
        </div>
        <TextareaField
          label="SEO Description"
          value={values.seoDescription}
          onChange={(seoDescription) => patch({ seoDescription })}
          rows={3}
        />
      </section>

      <div className="flex flex-col gap-2 border-t border-gray-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-ink-400">
          This is a UI-only preview — saving isn&rsquo;t connected to a database yet.
        </p>
        <div className="flex gap-3">
          <Link
            href={cancelHref}
            className="inline-flex h-11 items-center justify-center rounded-full border border-gray-200 px-5 text-sm font-semibold text-ink-800 transition-colors hover:bg-gray-50"
          >
            Cancel
          </Link>
          <Button type="submit">{submitLabel}</Button>
        </div>
      </div>
    </form>
  );
}
