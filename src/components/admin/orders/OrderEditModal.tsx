"use client";

import { useState } from "react";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import Badge from "@/components/admin/Badge";
import { TextField, SelectField, TextareaField } from "@/components/admin/form";
import { COURIER_COMPANIES, ORDER_STATUS_LABELS, VALID_ORDER_TRANSITIONS } from "@/lib/admin";
import { updateAdminOrderDetailsAction } from "@/app/actions/admin/orderActions";
import { useToast } from "@/components/ui/ToastProvider";
import type { AdminOrder } from "@/lib/admin/store";
import type { OrderStatus } from "@prisma/client";

// Only the current status plus its valid forward transitions are offered —
// previously every status was listed unconditionally, letting an admin pick
// e.g. "Delivered" from "Pending" and only find out it's invalid after
// submitting (OrderService.updateOrderStatus enforces the same table
// server-side and would reject it). Keeping the current status itself in
// the list lets the dropdown stay on it when no change is intended.
function buildStatusOptions(currentStatus: OrderStatus): { value: OrderStatus; label: string }[] {
  const allowed = [currentStatus, ...VALID_ORDER_TRANSITIONS[currentStatus]];
  return allowed.map((value) => ({ value, label: ORDER_STATUS_LABELS[value] }));
}

interface OrderEditModalProps {
  order: AdminOrder;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Edits only what's safe to change after an order exists: status, courier,
 * tracking number, and internal notes. Products, quantities, prices, and the
 * customer are permanent once an order is created — there is no UI for that
 * here by design.
 */
export default function OrderEditModal({ order, onClose, onSaved }: OrderEditModalProps) {
  const { success, error: toastError } = useToast();

  const currentCourierId = COURIER_COMPANIES.find((c) => c.name === order.courier)?.id ?? "";
  // order.status is typed via the legacy AdminOrderStatus mock type, but its
  // runtime value always comes straight from the real Prisma enum (see
  // getAdminOrdersAction's mapper) — safe to narrow here.
  const initialStatus = order.status as OrderStatus;

  const [status, setStatus] = useState<OrderStatus>(initialStatus);
  const [courierId, setCourierId] = useState(currentCourierId);
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? "");
  const [newNote, setNewNote] = useState("");
  const [noteVisibleToReseller, setNoteVisibleToReseller] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setError(null);
    setSaving(true);

    const courierName = COURIER_COMPANIES.find((c) => c.id === courierId)?.name ?? "";

    const result = await updateAdminOrderDetailsAction({
      orderId: order.id,
      status: status !== initialStatus ? status : undefined,
      courierName: courierName || undefined,
      trackingNumber: trackingNumber.trim() || undefined,
      note: newNote.trim() || undefined,
      noteVisibleToReseller: newNote.trim() ? noteVisibleToReseller : undefined,
    });

    setSaving(false);
    if (!result.success) {
      setError(result.error ?? "Failed to update order.");
      toastError(result.error ?? "Failed to update order.");
      return;
    }
    success("Order updated");
    onSaved();
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={`Edit ${order.orderNumber}`}
      description="Status, courier, tracking, and notes. Items and pricing can't be changed after an order is created."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {error && (
          <p role="alert" className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500">
            {error}
          </p>
        )}

        {/* Read-only order information — customer, and reseller attribution
            with deposit status when this order came through a reseller.
            Items/pricing/customer are permanent, shown here for context only. */}
        <dl className="grid gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-400">Customer</dt>
            <dd className="text-ink-800">{order.customerName || "—"}</dd>
            <dd className="text-xs text-ink-400">{order.phone || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-400">Submitted by</dt>
            {order.resellerName ? (
              <>
                <dd className="text-ink-800">{order.resellerName}</dd>
                <dd className="text-xs text-ink-400">Code: {order.resellerCode ?? "—"}</dd>
              </>
            ) : (
              <dd className="text-ink-400">Direct customer order</dd>
            )}
          </div>
          {order.resellerId && (
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-400">Security deposit</dt>
              <dd>
                {order.depositStatus === "VERIFIED" ? (
                  <Badge tone="green">Verified</Badge>
                ) : (
                  <Badge tone="amber">Pending</Badge>
                )}
              </dd>
            </div>
          )}
        </dl>

        <SelectField
          label="Order status"
          value={status}
          onChange={(value) => setStatus(value as OrderStatus)}
          options={buildStatusOptions(initialStatus)}
        />

        <SelectField
          label="Courier"
          value={courierId}
          onChange={setCourierId}
          placeholder="Not assigned"
          options={COURIER_COMPANIES.map((c) => ({ value: c.id, label: c.name }))}
        />

        <TextField
          label="Tracking number"
          value={trackingNumber}
          onChange={setTrackingNumber}
          placeholder="Not assigned"
        />

        {order.notes && (
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-400">Existing notes</p>
            <pre className="whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-xs text-ink-700">{order.notes}</pre>
          </div>
        )}

        <TextareaField
          label="Delivery note (optional)"
          value={newNote}
          rows={2}
          onChange={setNewNote}
          placeholder="e.g. Left with security guard, call before delivery, address landmark…"
        />

        <label className="flex items-center gap-2 text-xs font-medium text-ink-700">
          <input
            type="checkbox"
            checked={noteVisibleToReseller}
            onChange={(e) => setNoteVisibleToReseller(e.target.checked)}
            className="size-4 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
          Share this note with the reseller (visible on their order thread)
        </label>
      </div>
    </Modal>
  );
}
