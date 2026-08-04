"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import Modal from "@/components/admin/Modal";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ActionMenu from "@/components/admin/ActionMenu";
import Button from "@/components/ui/Button";
import { TextField, TextareaField, SelectField } from "@/components/admin/form";
import { slugify } from "@/lib/admin/products";
import {
  getAdminCategoriesAction,
  createCategoryAction,
  updateCategoryAction,
  deleteCategoryAction,
} from "@/app/actions/admin/catalogActions";
import type { CategoryInput } from "@/lib/admin/store";
import { useToast } from "@/components/ui/ToastProvider";

const EMPTY: CategoryInput = {
  name: "",
  slug: "",
  description: "",
  imageUrl: "",
  parentId: null,
};

export interface AdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  parentId?: string | null;
  position?: number;
  _count?: { products: number };
}

interface CategoriesManagerProps {
  initialCategories?: AdminCategoryRow[];
}

export default function CategoriesManager({ initialCategories = [] }: CategoriesManagerProps) {
  const { success, error } = useToast();
  const [categories, setCategories] = useState<AdminCategoryRow[]>(initialCategories);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<AdminCategoryRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<CategoryInput>(EMPTY);
  const [errors, setErrors] = useState<{ name?: string; slug?: string; global?: string }>({});
  const [slugTouched, setSlugTouched] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminCategoryRow | null>(null);

  const refreshCategories = async () => {
    const res = await getAdminCategoriesAction();
    if (res.success) {
      setCategories(res.categories);
    }
  };

  const sorted = useMemo(
    () => [...categories].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
    [categories],
  );

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return sorted;
    return sorted.filter((c) => c.name.toLowerCase().includes(query));
  }, [sorted, search]);

  const modalOpen = creating || editing !== null;

  function openCreate() {
    setDraft(EMPTY);
    setErrors({});
    setSlugTouched(false);
    setCreating(true);
    setEditing(null);
  }

  function openEdit(category: AdminCategoryRow) {
    setDraft({
      name: category.name,
      slug: category.slug,
      description: category.description || "",
      imageUrl: category.imageUrl || "",
      parentId: category.parentId || null,
    });
    setErrors({});
    setSlugTouched(true);
    setEditing(category);
    setCreating(false);
  }

  function closeModal() {
    setCreating(false);
    setEditing(null);
  }

  function patch(update: Partial<CategoryInput>) {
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

    if (editing) {
      const res = await updateCategoryAction(editing.id, draft);
      if (!res.success) {
        const errMsg = "error" in res ? res.error : "Failed to update category";
        setErrors({ global: errMsg });
        error(errMsg);
        return;
      }
      success("Category updated successfully");
    } else {
      const res = await createCategoryAction(draft);
      if (!res.success) {
        const errMsg = "error" in res ? res.error : "Failed to create category";
        setErrors({ global: errMsg });
        error(errMsg);
        return;
      }
      success("Category created successfully");
    }
    await refreshCategories();
    closeModal();
  }

  async function move(category: AdminCategoryRow, direction: "up" | "down") {
    const index = sorted.findIndex((c) => c.id === category.id);
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= sorted.length) return;
    const targetCategory = sorted[target];

    try {
      const res1 = await updateCategoryAction(category.id, { position: targetCategory.position ?? target });
      const res2 = await updateCategoryAction(targetCategory.id, { position: category.position ?? index });
      
      if (res1.success && res2.success) {
        success("Category order updated successfully");
      } else {
        error("Failed to update category order");
      }
    } catch {
      error("Failed to update category order");
    }
    await refreshCategories();
  }

  const parentOptions = (editing ? categories.filter((c) => c.id !== editing.id) : categories).map(
    (c) => ({ value: c.id, label: c.name }),
  );

  const columns: Column<AdminCategoryRow>[] = [
    {
      header: "Name",
      cell: (category) => (
        <button
          type="button"
          onClick={() => openEdit(category)}
          className="text-left font-medium text-ink-900 underline-offset-2 hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          {category.name}
        </button>
      ),
    },
    {
      header: "Slug",
      hideOnMobile: true,
      cell: (category) => <span className="font-mono text-xs text-ink-500">{category.slug}</span>,
    },
    {
      header: "Order",
      align: "right",
      cell: (category) => {
        const index = sorted.findIndex((c) => c.id === category.id);
        return (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => move(category, "up")}
              disabled={index === 0}
              aria-label={`Move ${category.name} up`}
              className="flex size-7 items-center justify-center rounded-md text-ink-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-ink-300"
            >
              <ArrowUp className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => move(category, "down")}
              disabled={index === sorted.length - 1}
              aria-label={`Move ${category.name} down`}
              className="flex size-7 items-center justify-center rounded-md text-ink-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-ink-300"
            >
              <ArrowDown className="size-4" aria-hidden="true" />
            </button>
          </div>
        );
      },
    },
    {
      header: "",
      align: "right",
      cell: (category) => (
        <ActionMenu
          items={[
            { label: "Edit", onSelect: () => openEdit(category) },
            { label: "View in store", href: `/categories/${category.slug}` },
            { label: "Delete", danger: true, onSelect: () => setDeleteTarget(category) },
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
          placeholder="Search categories…"
          aria-label="Search categories"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-64"
        />
        <button
          type="button"
          onClick={openCreate}
          className="flex h-10 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
        >
          <Plus className="size-4" aria-hidden="true" />
          Add Category
        </button>
      </div>

      <DataTable
        columns={columns}
        rows={visible}
        getRowId={(category) => category.id}
        onRowClick={(category) => openEdit(category)}
        emptyTitle="No categories found"
        emptyDescription="Create your first category to organize the catalog."
      />

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit category" : "Add category"}
        footer={
          <>
            <Button variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button onClick={save}>{editing ? "Save changes" : "Create category"}</Button>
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
          <SelectField
            label="Parent category"
            value={draft.parentId ?? ""}
            onChange={(value) => patch({ parentId: value || null })}
            placeholder="None (top level)"
            options={parentOptions}
          />
          <TextField
            label="Image URL"
            value={draft.imageUrl}
            onChange={(imageUrl) => patch({ imageUrl })}
            placeholder="/categories/electronics.svg"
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
        description="Products in this category won't be deleted, but they'll lose their category."
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (deleteTarget) {
            const res = await deleteCategoryAction(deleteTarget.id);
            if (res.success) {
              success("Category deleted successfully");
              await refreshCategories();
            } else {
              error(res.error ?? "Failed to delete category");
            }
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
