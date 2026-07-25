"use client";

import { Plus, Trash2 } from "lucide-react";
import { TextField } from "@/components/admin/form";

/**
 * UI types for the variable-product editor. These live entirely in component
 * state today (no backend model change) — they're the shape a future
 * `variants` repository would persist. Kept here so the editor is self-
 * contained and ready to wire to the store later.
 */
export interface VariantDraft {
  id: string;
  /** Attribute values, e.g. { color: "Black", size: "L" }. */
  attributes: Record<string, string>;
  sku: string;
  stock: string;
  price: string;
  salePrice: string;
  imageUrl: string;
}

export interface VariantEditorValue {
  /** "simple" hides the variant grid; "variable" shows it. */
  type: "simple" | "variable";
  /** Attribute names the variants are defined over, e.g. ["Color", "Size"]. */
  attributes: string[];
  variants: VariantDraft[];
}

interface VariantsEditorProps {
  value: VariantEditorValue;
  onChange: (next: VariantEditorValue) => void;
}

const ATTRIBUTE_PRESETS = ["Color", "Size", "Material", "Storage"];

let variantIdCounter = 0;
function newVariantId(): string {
  variantIdCounter += 1;
  return `var-draft-${Date.now()}-${variantIdCounter}`;
}

function newVariant(attributes: string[]): VariantDraft {
  const attrs: Record<string, string> = {};
  attributes.forEach((attribute) => (attrs[attribute] = ""));
  return {
    id: newVariantId(),
    attributes: attrs,
    sku: "",
    stock: "",
    price: "",
    salePrice: "",
    imageUrl: "",
  };
}

/**
 * Variable-product editor UI. Toggles between Simple (no variants) and
 * Variable (multi-attribute variants). Lets the merchant define attributes
 * (e.g. Color, Size) and a row per variant with SKU, stock, price, sale price,
 * and an image URL (UI-only — no upload wiring yet). Pure presentational state
 * management; no backend dependency.
 */
export default function VariantsEditor({ value, onChange }: VariantsEditorProps) {
  const isVariable = value.type === "variable";

  function setType(type: "simple" | "variable") {
    if (type === "simple") {
      onChange({ ...value, type });
      return;
    }
    // First switch to variable: seed one attribute + one variant row.
    const attributes = value.attributes.length > 0 ? value.attributes : ["Color"];
    onChange({
      type,
      attributes,
      variants: value.variants.length > 0 ? value.variants : [newVariant(attributes)],
    });
  }

  function addAttribute() {
    const used = new Set(value.attributes);
    const next = ATTRIBUTE_PRESETS.find((preset) => !used.has(preset)) ?? `Attribute ${value.attributes.length + 1}`;
    const attributes = [...value.attributes, next];
    onChange({
      ...value,
      attributes,
      variants: value.variants.map((variant) => ({ ...variant, attributes: { ...variant.attributes, [next]: "" } })),
    });
  }

  function renameAttribute(oldName: string, newName: string) {
    if (!newName.trim() || value.attributes.includes(newName)) return;
    const attributes = value.attributes.map((attribute) => (attribute === oldName ? newName : attribute));
    onChange({
      ...value,
      attributes,
      variants: value.variants.map((variant) => {
        const { [oldName]: _old, ...rest } = variant.attributes;
        return { ...variant, attributes: { ...rest, [newName]: _old ?? "" } };
      }),
    });
  }

  function removeAttribute(name: string) {
    const attributes = value.attributes.filter((attribute) => attribute !== name);
    onChange({
      ...value,
      attributes,
      variants: value.variants.map((variant) => {
        const rest = { ...variant.attributes };
        delete rest[name];
        return { ...variant, attributes: rest };
      }),
    });
  }

  function addVariant() {
    onChange({ ...value, variants: [...value.variants, newVariant(value.attributes)] });
  }

  function updateVariant(id: string, patch: Partial<VariantDraft>) {
    onChange({
      ...value,
      variants: value.variants.map((variant) => (variant.id === id ? { ...variant, ...patch } : variant)),
    });
  }

  function removeVariant(id: string) {
    onChange({ ...value, variants: value.variants.filter((variant) => variant.id !== id) });
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-ink-900">Product type</h3>
        <div className="inline-flex rounded-full border border-gray-200 bg-white p-0.5">
          {(["simple", "variable"] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setType(type)}
              aria-pressed={value.type === type}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${
                value.type === type ? "bg-primary-600 text-white" : "text-ink-600 hover:text-ink-900"
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {isVariable && (
        <>
          {/* Attributes */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">Attributes</p>
              <button
                type="button"
                onClick={addAttribute}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add attribute
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {value.attributes.map((attribute) => (
                <div key={attribute} className="flex items-center gap-1.5 rounded-full border border-gray-200 bg-white py-1 pl-3 pr-1.5">
                  <input
                    type="text"
                    value={attribute}
                    onChange={(event) => renameAttribute(attribute, event.target.value)}
                    className="w-24 bg-transparent text-xs font-semibold text-ink-800 focus-visible:outline-none"
                    aria-label={`Attribute name ${attribute}`}
                  />
                  <button
                    type="button"
                    onClick={() => removeAttribute(attribute)}
                    aria-label={`Remove attribute ${attribute}`}
                    className="flex size-5 items-center justify-center rounded-full text-ink-400 hover:bg-gray-100 hover:text-accent-500"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
              {value.attributes.length === 0 && (
                <p className="text-xs text-ink-400">No attributes yet — add one to define variants.</p>
              )}
            </div>
          </div>

          {/* Variants table */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                Variants ({value.variants.length})
              </p>
              <button
                type="button"
                onClick={addVariant}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add variant
              </button>
            </div>

            {value.variants.length === 0 ? (
              <p className="text-xs text-ink-400">No variants yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {value.variants.map((variant) => (
                  <li key={variant.id} className="rounded-xl border border-gray-100 bg-white p-3">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {value.attributes.map((attribute) => (
                        <TextField
                          key={attribute}
                          label={attribute}
                          value={variant.attributes[attribute] ?? ""}
                          onChange={(val) =>
                            updateVariant(variant.id, {
                              attributes: { ...variant.attributes, [attribute]: val },
                            })
                          }
                        />
                      ))}
                      <TextField
                        label="SKU"
                        mono
                        value={variant.sku}
                        onChange={(sku) => updateVariant(variant.id, { sku })}
                      />
                      <TextField
                        label="Stock"
                        type="number"
                        min={0}
                        value={variant.stock}
                        onChange={(stock) => updateVariant(variant.id, { stock })}
                      />
                      <TextField
                        label="Price (৳)"
                        type="number"
                        min={0}
                        value={variant.price}
                        onChange={(price) => updateVariant(variant.id, { price })}
                      />
                      <TextField
                        label="Sale price (৳)"
                        type="number"
                        min={0}
                        value={variant.salePrice}
                        onChange={(salePrice) => updateVariant(variant.id, { salePrice })}
                      />
                      <TextField
                        label="Image URL"
                        value={variant.imageUrl}
                        onChange={(imageUrl) => updateVariant(variant.id, { imageUrl })}
                        hint="Per-variant image (optional)."
                      />
                    </div>
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeVariant(variant.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-accent-500 hover:text-accent-500/80"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Remove variant
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
