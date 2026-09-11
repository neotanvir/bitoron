"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Layers, Package, Plus, Trash2 } from "lucide-react";
import Button from "@/components/ui/Button";
import { TextField, TextareaField, SelectField, ToggleField } from "@/components/admin/form";
import ProductImageUploader from "@/components/admin/products/ProductImageUploader";
import { formatTaka } from "@/lib/format";
import VariantImageControl from "@/components/admin/products/VariantImageControl";
import {
  PRODUCT_STATUS_OPTIONS,
  generateVariantsFromAttributes,
  productFormToInput,
  setDefaultVariant,
  slugify,
} from "@/lib/admin/products";
import type {
  BrandOption,
  CategoryOption,
  HomepagePlacementFormValue,
  ProductFormValues,
} from "@/lib/admin/products";
import {
  HOMEPAGE_SECTION_MAX_PRODUCTS,
  PRIORITY_MAX,
  PRIORITY_MIN,
  sectionLabel,
} from "@/lib/homepage/productPlacement";
import type { ProductAttribute, ProductInput, ProductVariant } from "@/lib/admin/store";
import type { ProductStatus } from "@/lib/database";

interface ProductFormProps {
  initialValues: ProductFormValues;
  brands: BrandOption[];
  categories: CategoryOption[];
  submitLabel: string;
  cancelHref: string;
  /** Optional pre-allocated or existing Product ID for targeting product-specific upload folder. */
  productId?: string;
  onSubmit: (input: ProductInput) => void;
  /** Saves the current form state as a DRAFT, bypassing the publish-required-field validation below — a draft may be incomplete. Omit to hide the Save Draft action. */
  onSaveDraft?: (input: ProductInput) => void;
}

type RequiredFieldKey = "name" | "slug" | "categoryId" | "sellingPrice" | "stock" | "images";
type FieldErrors = Partial<Record<RequiredFieldKey, string>>;

// Stable ids so validation can scroll/focus a specific field — order here is
// also the order missing fields are listed/focused in, matching the visual
// top-to-bottom layout of the form.
const FIELD_IDS: Record<RequiredFieldKey, string> = {
  name: "product-field-name",
  slug: "product-field-slug",
  categoryId: "product-field-category",
  sellingPrice: "product-field-price",
  stock: "product-field-stock",
  images: "product-field-images",
};

// Human-readable labels for the "missing required fields" summary message —
// intentionally distinct from the field-level error text, matching the
// requested message format (e.g. "Product Name" rather than "Name").
const FIELD_LABELS: Record<RequiredFieldKey, string> = {
  name: "Product Name",
  slug: "Slug",
  categoryId: "Category",
  sellingPrice: "Price",
  stock: "Stock Quantity",
  images: "Product Image",
};

/**
 * Reusable create/edit product form with Simple and Variable product support.
 */
export default function ProductForm({
  initialValues,
  brands,
  categories,
  submitLabel,
  cancelHref,
  productId,
  onSubmit,
  onSaveDraft,
}: ProductFormProps) {
  const [values, setValues] = useState<ProductFormValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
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
  const resellerCost = Number(values.resellerPrice) || cost;
  const profit = price - resellerCost;

  // Attribute Handlers
  function addAttribute() {
    const next: ProductAttribute = {
      id: `attr_${Date.now()}`,
      name: "",
      options: [],
    };
    patch({ attributes: [...values.attributes, next] });
  }

  function updateAttributeName(index: number, name: string) {
    const updated = [...values.attributes];
    updated[index] = { ...updated[index], name };
    patch({ attributes: updated });
  }

  function updateAttributeOptions(index: number, rawOptions: string) {
    // Deliberately does NOT filter empty segments or dedupe here: the
    // displayed value is `options.join(", ")`, so stripping a trailing
    // empty segment (from a just-typed comma) on every keystroke would
    // erase the comma the user just typed before they can type the next
    // option. Cleanup happens once, at generation time, in
    // generateVariantsFromAttributes.
    const options = rawOptions.split(",").map((o) => o.trimStart());
    const updated = [...values.attributes];
    updated[index] = { ...updated[index], options };
    patch({ attributes: updated });
  }

  function removeAttribute(index: number) {
    const updated = values.attributes.filter((_, i) => i !== index);
    patch({ attributes: updated });
  }

  function generateVariants() {
    // Existing variants are passed in so combinations that survive the
    // regeneration keep the admin's edited SKU/price/stock — see
    // generateVariantsFromAttributes.
    const variants = generateVariantsFromAttributes(
      values.attributes,
      price,
      values.sku,
      values.variants,
    );
    patch({ variants });
  }

  function updateVariant(index: number, changes: Partial<ProductVariant>) {
    const updated = [...values.variants];
    updated[index] = { ...updated[index], ...changes };
    patch({ variants: updated });
  }

  function removeVariant(index: number) {
    const updated = values.variants.filter((_, i) => i !== index);
    patch({ variants: updated });
  }

  /** Marks one variant as default by stable id, clearing every other. */
  function selectDefaultVariant(variantId: string | null) {
    patch({ variants: setDefaultVariant(values.variants, variantId) });
  }

  /** Updates one homepage rail's membership without touching the other two. */
  function updatePlacement(index: number, changes: Partial<HomepagePlacementFormValue>) {
    const updated = values.homepagePlacements.map((placement, i) =>
      i === index ? { ...placement, ...changes } : placement,
    );
    patch({ homepagePlacements: updated });
  }

  /**
   * Required-for-publish fields — mirrors what `createAdminProductAction`/
   * `updateAdminProductAction` enforce server-side (that check is
   * authoritative; this is UX-only so the admin never round-trips to the
   * server just to find out a field was empty). A variable product's stock
   * lives on its variants, not the top-level Stock field, so that field is
   * only required for a simple product with no generated variant matrix.
   */
  function findMissingRequiredFields(current: ProductFormValues): FieldErrors {
    const nextErrors: FieldErrors = {};
    if (!current.name.trim()) nextErrors.name = "Product name is required.";
    if (!current.slug.trim()) nextErrors.slug = "Slug is required.";
    if (!current.categoryId) nextErrors.categoryId = "Category is required.";
    if (!current.sellingPrice.trim()) nextErrors.sellingPrice = "Price is required.";
    const stockMissing =
      current.productType === "VARIABLE" ? current.variants.length === 0 : !current.stock.trim();
    if (stockMissing) {
      nextErrors.stock =
        current.productType === "VARIABLE"
          ? "Generate at least one variant (with stock) before publishing."
          : "Stock quantity is required.";
    }
    if (current.images.length === 0) nextErrors.images = "At least one product image is required.";
    return nextErrors;
  }

  function focusFirstInvalidField(nextErrors: FieldErrors) {
    const firstKey = (Object.keys(FIELD_IDS) as RequiredFieldKey[]).find((key) => nextErrors[key]);
    if (!firstKey) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(FIELD_IDS[firstKey]);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
    });
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors = findMissingRequiredFields(values);
    setErrors(nextErrors);

    const missingKeys = (Object.keys(FIELD_IDS) as RequiredFieldKey[]).filter((key) => nextErrors[key]);
    if (missingKeys.length > 0) {
      setFormError(
        `Please complete the following required fields: ${missingKeys.map((key) => FIELD_LABELS[key]).join(", ")}.`,
      );
      focusFirstInvalidField(nextErrors);
      return;
    }

    setFormError(null);
    onSubmit(productFormToInput(values));
  }

  // Draft saves intentionally skip all of the above — incomplete
  // information is expected and allowed; the server persists it with
  // status DRAFT regardless of what's filled in.
  function handleSaveDraft() {
    setErrors({});
    setFormError(null);
    onSaveDraft?.(productFormToInput(values));
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-8">
      {formError && (
        <div role="alert" className="rounded-xl bg-danger-50 p-4 text-sm font-medium text-danger-700">
          {formError}
        </div>
      )}

      {/* Product Type Selector */}
      <section className="rounded-2xl border border-gray-100 bg-white p-5">
        <h3 className="text-sm font-bold text-ink-900">Product Type</h3>
        <p className="mt-1 text-xs text-ink-500">
          Choose whether this product is a simple standalone item or has variants (like color/size).
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => patch({ productType: "SIMPLE" })}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all ${
              values.productType !== "VARIABLE"
                ? "border-primary-600 bg-primary-50/40 text-primary-900 ring-2 ring-primary-600/20"
                : "border-gray-200 bg-white text-ink-700 hover:border-gray-300"
            }`}
          >
            <Package className="size-5 shrink-0 text-primary-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-sm">Simple Product</p>
              <p className="text-xs text-ink-500">Single price, SKU, and stock count.</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => patch({ productType: "VARIABLE" })}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all ${
              values.productType === "VARIABLE"
                ? "border-primary-600 bg-primary-50/40 text-primary-900 ring-2 ring-primary-600/20"
                : "border-gray-200 bg-white text-ink-700 hover:border-gray-300"
            }`}
          >
            <Layers className="size-5 shrink-0 text-primary-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-sm">Variable Product</p>
              <p className="text-xs text-ink-500">Multiple options like Color, Size, with individual SKUs and prices.</p>
            </div>
          </button>
        </div>
      </section>

      {/* Basic Info */}
      <section className="grid gap-4 sm:grid-cols-2">
        <TextField
          id={FIELD_IDS.name}
          label="Name"
          required
          value={values.name}
          onChange={handleNameChange}
          error={errors.name}
          autoFocus
        />
        <TextField
          id={FIELD_IDS.slug}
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
          id={FIELD_IDS.categoryId}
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

      {/* Variable Product Options & Matrix */}
      {values.productType === "VARIABLE" && (
        <section className="flex flex-col gap-6 rounded-2xl border border-gray-200 bg-white p-5">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink-900">Attributes & Variants</h3>
                <p className="text-xs text-ink-500">
                  Define attributes (e.g. Size, Color) and generate variant combinations.
                </p>
              </div>
              <button
                type="button"
                onClick={addAttribute}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-gray-50"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add Attribute
              </button>
            </div>

            {/* Attributes List */}
            <div className="mt-4 flex flex-col gap-3">
              {values.attributes.map((attr, index) => (
                <div key={attr.id} className="grid grid-cols-1 items-start gap-3 rounded-xl border border-gray-100 bg-gray-50/60 p-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <TextField
                      label="Attribute Name"
                      placeholder="e.g. Color, Size"
                      value={attr.name}
                      onChange={(name) => updateAttributeName(index, name)}
                    />
                  </div>
                  <div className="sm:col-span-7">
                    <TextField
                      label="Options (comma-separated)"
                      placeholder="e.g. Red, Blue, Green"
                      value={attr.options.join(", ")}
                      onChange={(opts) => updateAttributeOptions(index, opts)}
                    />
                  </div>
                  <div className="flex justify-end sm:col-span-1 sm:pt-7">
                    <button
                      type="button"
                      onClick={() => removeAttribute(index)}
                      className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-accent-500"
                      aria-label="Remove attribute"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
              {values.attributes.length === 0 && (
                <p className="rounded-xl border border-dashed border-gray-200 p-4 text-center text-xs text-ink-400">
                  No attributes added yet. Click &quot;Add Attribute&quot; to begin.
                </p>
              )}
            </div>

            {values.attributes.length > 0 && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={generateVariants}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-primary-700"
                >
                  Generate Variants Matrix
                </button>
              </div>
            )}
          </div>

          {/* Variants Table */}
          {values.variants.length > 0 && (
            <div className="mt-2 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-ink-400">
                  Generated Variants ({values.variants.length})
                </h4>
                {values.variants.some((v) => v.isDefault) && (
                  <button
                    type="button"
                    onClick={() => selectDefaultVariant(null)}
                    className="rounded-md px-2 py-1 text-[11px] font-semibold text-ink-500 transition-colors hover:bg-gray-100 hover:text-ink-800"
                  >
                    Clear default variant
                  </button>
                )}
              </div>
              <p className="text-[11px] text-ink-400">
                Image is optional per variant. The default variant is pre-selected on the product page.
              </p>
              <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white">
                <table className="w-full min-w-[600px] text-xs">
                  <thead className="bg-gray-50 text-left font-semibold text-ink-600">
                    <tr>
                      <th className="px-3 py-2">Variant</th>
                      <th className="px-3 py-2">Image</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2 text-right">Price (৳)</th>
                      <th className="px-3 py-2 text-right">Stock</th>
                      <th className="px-3 py-2 text-center">Default</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {values.variants.map((variant, index) => (
                      <tr key={variant.id} className="hover:bg-gray-50/50">
                        <td className="px-3 py-2 font-medium text-ink-900">{variant.name}</td>
                        <td className="px-3 py-2">
                          <VariantImageControl
                            imageUrl={variant.imageUrl}
                            variantName={variant.name}
                            productId={productId}
                            onChange={(image) => updateVariant(index, image)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={variant.sku}
                            onChange={(e) => updateVariant(index, { sku: e.target.value })}
                            className="h-8 rounded border border-gray-200 px-2 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            value={variant.price}
                            onChange={(e) => updateVariant(index, { price: Number(e.target.value) })}
                            className="h-8 w-24 rounded border border-gray-200 px-2 text-right font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            value={variant.stock}
                            onChange={(e) => updateVariant(index, { stock: Number(e.target.value) })}
                            className="h-8 w-20 rounded border border-gray-200 px-2 text-right font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          {/* Keyed on the stable variant id, never the row index —
                              regeneration and reordering both move positions. */}
                          <input
                            type="radio"
                            name="default-variant"
                            checked={Boolean(variant.isDefault)}
                            onChange={() => selectDefaultVariant(variant.id)}
                            aria-label={`Set ${variant.name} as the default variant`}
                            className="size-4 cursor-pointer accent-primary-600"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeVariant(index)}
                            className="rounded p-1 text-ink-400 hover:text-accent-500"
                            aria-label={`Remove ${variant.name}`}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Pricing & Stock */}
      <section className="grid gap-4 sm:grid-cols-4">
        <TextField
          label="Cost Price / Base (৳)"
          type="number"
          min={0}
          value={values.costPrice}
          onChange={(costPrice) => patch({ costPrice })}
          hint="Supplier/internal cost."
        />
        <TextField
          label="Min. Selling Price / MSP (৳)"
          type="number"
          min={0}
          value={values.minSellingPrice}
          onChange={(minSellingPrice) => patch({ minSellingPrice })}
          hint="Reseller floor price."
        />
        <TextField
          id={FIELD_IDS.sellingPrice}
          label="Customer Selling Price (৳)"
          required
          type="number"
          min={0}
          value={values.sellingPrice}
          onChange={(sellingPrice) => patch({ sellingPrice })}
          error={errors.sellingPrice}
          hint="Suggested retail price."
        />
        <TextField
          label="Reseller Purchase Price (৳)"
          type="number"
          min={0}
          value={values.resellerPrice}
          onChange={(resellerPrice) => patch({ resellerPrice })}
          hint="What a reseller pays. Leave blank to use Cost Price."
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
          <p className="text-xs text-ink-400">Selling price − reseller purchase price.</p>
        </div>
        <TextField
          id={FIELD_IDS.stock}
          label="Stock"
          required={values.productType !== "VARIABLE"}
          type="number"
          min={0}
          value={values.stock}
          onChange={(stock) => patch({ stock })}
          error={errors.stock}
          hint={values.productType === "VARIABLE" ? "Set per-variant above for variable products." : undefined}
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

      {/* Availability */}
      <section className="grid gap-4 rounded-2xl border border-gray-100 bg-white p-5 sm:grid-cols-2">
        <ToggleField
          label="Available for Customers"
          checked={values.isAvailableForCustomers}
          onChange={(isAvailableForCustomers) => patch({ isAvailableForCustomers })}
          hint="Shown and purchasable on the customer storefront."
        />
        <ToggleField
          label="Available for Resellers"
          checked={values.isAvailableForResellers}
          onChange={(isAvailableForResellers) => patch({ isAvailableForResellers })}
          hint="Shown and orderable from the reseller panel."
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
        <ProductImageUploader
          id={FIELD_IDS.images}
          images={values.images}
          productId={productId}
          onChange={(images) => patch({ images })}
          error={errors.images}
        />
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

      {/* Homepage Placement — the single place manual rail membership is
          edited. Deliberately three independent controls rather than one
          "Show on Homepage" toggle. New Arrival is automatic and absent. */}
      <section className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
        <div>
          <h3 className="text-sm font-bold text-ink-900">Homepage Placement</h3>
          <p className="mt-0.5 text-xs text-ink-500">
            Each section holds up to {HOMEPAGE_SECTION_MAX_PRODUCTS} products. Priority 1 shows first.
            New Arrival is automatic and cannot be set here.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {values.homepagePlacements.map((placement, index) => (
            <div
              key={placement.section}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5"
            >
              <label className="flex flex-1 items-center gap-2.5 text-sm font-medium text-ink-800">
                <input
                  type="checkbox"
                  checked={placement.enabled}
                  onChange={(event) => updatePlacement(index, { enabled: event.target.checked })}
                  className="size-4 cursor-pointer accent-primary-600"
                />
                {sectionLabel(placement.section)}
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold text-ink-600">
                Priority
                <input
                  type="number"
                  min={PRIORITY_MIN}
                  max={PRIORITY_MAX}
                  value={placement.priority}
                  disabled={!placement.enabled}
                  onChange={(event) => updatePlacement(index, { priority: event.target.value })}
                  aria-label={`${sectionLabel(placement.section)} priority`}
                  className="h-8 w-20 rounded border border-gray-200 px-2 text-right font-mono text-xs disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-ink-300"
                />
              </label>
            </div>
          ))}
        </div>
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
        {onSaveDraft && (
          <Button type="button" variant="secondary" onClick={handleSaveDraft}>
            Save Draft
          </Button>
        )}
        <Button type="submit">{submitLabel}</Button>
      </div>
    </form>
  );
}
