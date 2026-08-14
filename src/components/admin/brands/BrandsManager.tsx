"use client";

import { useMemo, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import Modal from "@/components/admin/Modal";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ActionMenu from "@/components/admin/ActionMenu";
import Button from "@/components/ui/Button";
import { TextField, TextareaField } from "@/components/admin/form";
import { slugify } from "@/lib/admin/products";
import {
  getAdminBrandsAction,
  createBrandAction,
  updateBrandAction,
  deleteBrandAction,
} from "@/app/actions/admin/catalogActions";
import type { BrandInput } from "@/lib/admin/store";
import { useToast } from "@/components/ui/ToastProvider";

const EMPTY: BrandInput = { name: "", slug: "", description: "", logoUrl: null };

export interface AdminBrandRow {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  _count?: { products: number };
}

interface BrandsManagerProps {
  initialBrands?: AdminBrandRow[];
}

export default function BrandsManager({ initialBrands = [] }: BrandsManagerProps) {
  const [brands, setBrands] = useState<AdminBrandRow[]>(initialBrands);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<AdminBrandRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<BrandInput>(EMPTY);
  const [errors, setErrors] = useState<{ name?: string; slug?: string; global?: string }>({});
  const [slugTouched, setSlugTouched] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminBrandRow | null>(null);

  const [isPending, startTransition] = useTransition();
  const { success, error } = useToast();

  const refreshBrands = async () => {
    const res = await getAdminBrandsAction();
    if (res.success) {
      setBrands(res.brands);
    }
  };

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

  function openEdit(brand: AdminBrandRow) {
    setDraft({
      name: brand.name,
      slug: brand.slug,
      description: brand.description || "",
      logoUrl: brand.logoUrl || null,
    });
    setErrors({});
    setSlugTouched(true);
    setEditing(brand);
    setCreating(false);
  }

  function closeModal() {
    if (isPending) return;
    setCreating(false);
    setEditing(null);
  }

  function patch(update: Partial<BrandInput>) {
    setDraft((current) => ({ ...current, ...update }));
  }

  function handleNameChange(name: string) {
    patch(slugTouched ? { name } : { name, slug: slugify(name) });
  }

  async function save() {
    const nextErrors: typeof errors = {};
    if (!draft.name.trim()) nextErrors.name = "Name is required";
    if (!draft.slug.trim()) nextErrors.slug = "Slug is required";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    startTransition(async () => {
      if (editing) {
        const res = await updateBrandAction(editing.id, draft);
        if (!res.success) {
          const errMsg = "error" in res ? res.error : "Failed to update brand";
          setErrors({ global: errMsg });
          error(errMsg);
          return;
        }
        success("Brand updated successfully");
      } else {
        const res = await createBrandAction(draft);
        if (!res.success) {
          const errMsg = "error" in res ? res.error : "Failed to create brand";
          setErrors({ global: errMsg });
          error(errMsg);
          return;
        }
        success("Brand created successfully");
      }
      await refreshBrands();
      closeModal();
    });
  }

  const columns: Column<AdminBrandRow>[] = [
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
      cell: (brand) => brand._count?.products ?? 0,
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
        // Mobile: only Name + the ⋯ action column stay visible, so let the
        // table fit the viewport instead of forcing the default 640px floor.
        tableMinWidthClass="min-w-0"
        emptyTitle="No brands found"
        emptyDescription="Add the brands you stock to tag products with them."
      />

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit brand" : "Add brand"}
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={isPending}>
              Cancel
            </Button>
            <Button onClick={save} disabled={isPending}>
              {editing ? (isPending ? "Saving..." : "Save changes") : (isPending ? "Creating..." : "Create brand")}
            </Button>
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
            disabled={isPending}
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
            disabled={isPending}
          />
          <TextField
            label="Logo URL"
            value={draft.logoUrl ?? ""}
            onChange={(value) => patch({ logoUrl: value || null })}
            placeholder="https://…"
            disabled={isPending}
          />
          <TextareaField
            label="Description"
            value={draft.description}
            onChange={(description) => patch({ description })}
            rows={3}
            disabled={isPending}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `Delete “${deleteTarget.name}”?` : ""}
        description="Products from this brand won't be deleted, but they'll lose their brand."
        confirmLabel="Delete"
        loading={isPending}
        danger
        onConfirm={async () => {
          if (deleteTarget) {
            startTransition(async () => {
              const res = await deleteBrandAction(deleteTarget.id);
              if (res.success) {
                success("Brand deleted successfully");
                await refreshBrands();
              } else {
                error(res.error ?? "Failed to delete brand");
              }
              setDeleteTarget(null);
            });
          }
        }}
        onCancel={() => !isPending && setDeleteTarget(null)}
      />
    </div>
  );
}
