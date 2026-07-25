"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import Modal from "@/components/admin/Modal";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ActionMenu from "@/components/admin/ActionMenu";
import Button from "@/components/ui/Button";
import { TextField, TextareaField } from "@/components/admin/form";
import { slugify } from "@/lib/admin/products";
import { useAdminService, useBrands, useProducts } from "@/lib/admin/store";
import type { AdminBrand, BrandInput } from "@/lib/admin/store";

const EMPTY: BrandInput = { name: "", slug: "", description: "", logoUrl: null };

export default function BrandsManager() {
  const brands = useBrands();
  const products = useProducts();
  const service = useAdminService();

  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<AdminBrand | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<BrandInput>(EMPTY);
  const [errors, setErrors] = useState<{ name?: string; slug?: string }>({});
  const [slugTouched, setSlugTouched] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminBrand | null>(null);

  const productCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const product of products) {
      if (product.brandId) counts.set(product.brandId, (counts.get(product.brandId) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const sorted = [...brands].sort((a, b) => a.name.localeCompare(b.name));
    if (!query) return sorted;
    return sorted.filter((b) => b.name.toLowerCase().includes(query));
  }, [brands, search]);

  const modalOpen = creating || editing !== null;

  function openCreate() {
    setDraft(EMPTY);
    setErrors({});
    setSlugTouched(false);
    setCreating(true);
    setEditing(null);
  }

  function openEdit(brand: AdminBrand) {
    setDraft({
      name: brand.name,
      slug: brand.slug,
      description: brand.description,
      logoUrl: brand.logoUrl,
    });
    setErrors({});
    setSlugTouched(true);
    setEditing(brand);
    setCreating(false);
  }

  function closeModal() {
    setCreating(false);
    setEditing(null);
  }

  function patch(update: Partial<BrandInput>) {
    setDraft((current) => ({ ...current, ...update }));
  }

  function handleNameChange(name: string) {
    patch(slugTouched ? { name } : { name, slug: slugify(name) });
  }

  function save() {
    const nextErrors: typeof errors = {};
    if (!draft.name.trim()) nextErrors.name = "Name is required";
    if (!draft.slug.trim()) nextErrors.slug = "Slug is required";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (editing) service.brands.update(editing.id, draft);
    else service.brands.create(draft);
    closeModal();
  }

  const columns: Column<AdminBrand>[] = [
    {
      header: "Name",
      cell: (brand) => (
        <button
          type="button"
          onClick={() => openEdit(brand)}
          className="text-left font-medium text-ink-900 underline-offset-2 hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          {brand.name}
        </button>
      ),
    },
    {
      header: "Slug",
      hideOnMobile: true,
      cell: (brand) => <span className="font-mono text-xs text-ink-500">{brand.slug}</span>,
    },
    {
      header: "Products",
      align: "right",
      hideOnMobile: true,
      cell: (brand) => productCount.get(brand.id) ?? 0,
    },
    {
      header: "",
      align: "right",
      cell: (brand) => (
        <ActionMenu
          items={[
            { label: "Edit", onSelect: () => openEdit(brand) },
            { label: "Delete", danger: true, onSelect: () => setDeleteTarget(brand) },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search brands…"
          aria-label="Search brands"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-64"
        />
        <button
          type="button"
          onClick={openCreate}
          className="flex h-10 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
        >
          <Plus className="size-4" aria-hidden="true" />
          Add Brand
        </button>
      </div>

      <DataTable
        columns={columns}
        rows={visible}
        getRowId={(brand) => brand.id}
        onRowClick={(brand) => openEdit(brand)}
        emptyTitle="No brands found"
        emptyDescription="Add the brands you stock to tag products with them."
      />

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit brand" : "Add brand"}
        footer={
          <>
            <Button variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button onClick={save}>{editing ? "Save changes" : "Create brand"}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextField
            label="Name"
            required
            value={draft.name}
            onChange={handleNameChange}
            error={errors.name}
            autoFocus
          />
          <TextField
            label="Slug"
            required
            mono
            value={draft.slug}
            onChange={(slug) => {
              setSlugTouched(true);
              patch({ slug });
            }}
            error={errors.slug}
          />
          <TextField
            label="Logo URL"
            value={draft.logoUrl ?? ""}
            onChange={(value) => patch({ logoUrl: value || null })}
            placeholder="https://…"
          />
          <TextareaField
            label="Description"
            value={draft.description}
            onChange={(description) => patch({ description })}
            rows={3}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `Delete “${deleteTarget.name}”?` : ""}
        description="Products from this brand won't be deleted, but they'll lose their brand."
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (deleteTarget) service.brands.remove(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
