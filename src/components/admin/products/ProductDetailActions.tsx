"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";

interface ProductDetailActionsProps {
  productId: string;
  productName: string;
}

export default function ProductDetailActions({ productId, productName }: ProductDetailActionsProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="flex gap-3">
      <Link
        href={`/admin/products/${productId}/edit`}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-200 px-4 text-sm font-semibold text-ink-800 transition-colors hover:bg-gray-50"
      >
        <Pencil className="size-4" aria-hidden="true" />
        Edit
      </Link>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-200 px-4 text-sm font-semibold text-accent-500 transition-colors hover:bg-accent-500/10"
      >
        <Trash2 className="size-4" aria-hidden="true" />
        Delete
      </button>

      <ConfirmDialog
        open={confirmOpen}
        title={`Delete "${productName}"?`}
        description="This is a UI preview — deleting isn't connected to a database yet, so nothing will actually be removed."
        confirmLabel="Delete"
        danger
        onConfirm={() => setConfirmOpen(false)}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
