"use client";

import { useState } from "react";
import Image from "next/image";
import { Check, Truck, X } from "lucide-react";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import { COURIER_COMPANIES, orderTimeline, humanizeOrderStatus } from "@/lib/admin";
import { getMediaUrl } from "@/lib/media";
import {
  orderGrandTotal,
  orderItemTotal,
  orderSubtotal,
  useProduct,
} from "@/lib/admin/store";
import type { AdminOrder } from "@/lib/admin/store";
import { verifyOrderDepositProofAction } from "@/app/actions/admin/orderActions";
import { useToast } from "@/components/ui/ToastProvider";

interface OrderDetailModalProps {
  order: AdminOrder;
  onClose: () => void;
  /** Opens the edit modal for this order. */
  onEdit: () => void;
  /** Refetches orders after an in-modal action (e.g. deposit proof verify/reject). */
  onSaved?: () => void;
}

/** Payment-method enum → human label. */
const PAYMENT_LABELS: Record<AdminOrder["paymentMethod"], string> = {
  COD: "Cash on Delivery",
  BKASH: "bKash",
  NAGAD: "Nagad",
  CARD: "Card",
  BANK: "Bank Transfer",
};

/** A labeled read-only field. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-400">{label}</dt>
      <dd className="text-sm text-ink-800">{children}</dd>
    </div>
  );
}

/** Renders an order line item with its product thumbnail (when available). */
function OrderItemRow({ item }: { item: AdminOrder["items"][number] }) {
  const product = useProduct(item.productId ?? "");
  const image = product?.images[0] ? getMediaUrl(product.images[0]) : undefined;
  const sku = product?.sku || item.productId || "—";

  return (
    <li className="flex items-center gap-3 py-3">
      <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-gray-50">
        {image ? (
          <Image
            src={image}
            alt={item.name}
            fill
            unoptimized
            sizes="48px"
            className="object-cover"
          />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink-900">{item.name}</p>
        <p className="text-xs text-ink-400">SKU: {sku}</p>
      </div>
      <div className="hidden text-right text-xs text-ink-500 sm:block">
        <p>{formatTaka(item.price)}</p>
        <p className="text-ink-400">× {item.quantity}</p>
      </div>
      {item.discount > 0 ? (
        <div className="hidden text-right text-xs text-accent-500 sm:block">
          −{formatTaka(item.discount)}
        </div>
      ) : (
        <div className="hidden sm:block sm:w-16" aria-hidden="true" />
      )}
      <div className="w-20 text-right text-sm font-semibold text-ink-900">
        {formatTaka(orderItemTotal(item))}
      </div>
    </li>
  );
}

/**
 * Read-only order detail view. Displays the full order — header, customer,
 * items, financial summary, and a status timeline. Editing is a separate
 * action (via the `Edit order` button), preserving the existing edit flow.
 *
 * All data is read from the shared order store (through `useProduct` for line
 * thumbnails), so the view stays in sync with status updates automatically.
 */
export default function OrderDetailModal({ order, onClose, onEdit, onSaved }: OrderDetailModalProps) {
  const { success, error: toastError } = useToast();
  const [verifying, setVerifying] = useState(false);

  async function handleVerifyDeposit(approve: boolean) {
    setVerifying(true);
    const result = await verifyOrderDepositProofAction({ orderId: order.id, approve });
    setVerifying(false);
    if (!result.success) {
      toastError(result.error ?? "Failed to update deposit proof.");
      return;
    }
    success(approve ? "Deposit proof verified" : "Deposit proof rejected");
    onSaved?.();
  }

  const timeline = orderTimeline(order.status);
  const subtotal = orderSubtotal(order.items);
  const itemDiscount = order.items.reduce((sum, item) => sum + item.discount, 0);
  const grandTotal = orderGrandTotal(order);
  const courierName =
    COURIER_COMPANIES.find((c) => c.id === order.courier)?.name ?? order.courier ?? "—";

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={order.orderNumber}
      description={`Order placed ${formatDate(new Date(order.createdAt))}`}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-ink-400">Internal ID: {order.id}</span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button onClick={onEdit}>Edit order</Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {/* Status row */}
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusTone(order.status)}>{humanizeOrderStatus(order.status)}</Badge>
          <Badge tone={statusTone(order.paymentStatus)}>
            {humanizeStatus(order.paymentStatus)}
          </Badge>
          <Badge tone="gray">{PAYMENT_LABELS[order.paymentMethod]}</Badge>
          <span className="ml-auto text-xs text-ink-400">
            Updated {formatDate(new Date(order.updatedAt))}
          </span>
        </div>

        {/* Customer + fulfillment details */}
        <dl className="grid gap-4 rounded-xl border border-gray-100 bg-gray-50/70 p-4 sm:grid-cols-2">
          <Field label="Customer">{order.customerName || "—"}</Field>
          <Field label="Phone">{order.phone || "—"}</Field>
          <Field label="Email">{order.email || "—"}</Field>
          <Field label="Source">{humanizeStatus(order.source)}</Field>
          <Field label="Reseller">{order.resellerName || "—"}</Field>
          <Field label="Reseller code">{order.resellerCode || "—"}</Field>
          {order.resellerId && (
            <Field label="Security deposit">
              {order.depositStatus === "VERIFIED" ? (
                <Badge tone="green">Verified</Badge>
              ) : (
                <Badge tone="amber">Pending</Badge>
              )}
            </Field>
          )}
          {order.depositProofStatus && order.depositProofStatus !== "NOT_REQUIRED" && (
            <Field label="Deposit proof">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  tone={
                    order.depositProofStatus === "VERIFIED"
                      ? "green"
                      : order.depositProofStatus === "REJECTED"
                        ? "red"
                        : "amber"
                  }
                >
                  {humanizeStatus(order.depositProofStatus)}
                </Badge>
                {order.depositProofUrl && (
                  <a
                    href={order.depositProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-primary-600 underline"
                  >
                    View proof
                  </a>
                )}
                {order.depositProofStatus === "SUBMITTED" && (
                  <div className="flex gap-2">
                    <Button
                      onClick={() => handleVerifyDeposit(true)}
                      disabled={verifying}
                      className="!h-8 !px-3 !text-xs"
                    >
                      Verify
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => handleVerifyDeposit(false)}
                      disabled={verifying}
                      className="!h-8 !px-3 !text-xs"
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
              {order.depositProofRemarks && (
                <p className="mt-1 text-xs text-ink-500">Remarks: {order.depositProofRemarks}</p>
              )}
            </Field>
          )}
          <Field label="Shipping address">{order.address || "—"}</Field>
          <Field label="Billing address">
            {order.billingAddress || order.address || "—"}
          </Field>
          <Field label="Courier">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="size-4 text-ink-400" aria-hidden="true" />
              {courierName}
            </span>
          </Field>
          <Field label="Tracking number">{order.trackingNumber || "—"}</Field>
          {order.notes ? (
            <div className="sm:col-span-2">
              <Field label="Notes">{order.notes}</Field>
            </div>
          ) : null}
        </dl>

        {/* Timeline */}
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-bold text-ink-900">Order timeline</h3>
          <ol className="flex flex-wrap items-center gap-2">
            {timeline.steps.map((step, index) => (
              <li key={step.status} className="flex items-center gap-2">
                <span
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                    step.current
                      ? timeline.terminated
                        ? "bg-accent-500 text-white"
                        : "bg-primary-600 text-white"
                      : step.reached
                        ? "bg-success-500/15 text-success-600"
                        : "bg-gray-100 text-ink-400"
                  }`}
                  aria-current={step.current ? "step" : undefined}
                >
                  {step.reached && !step.current ? (
                    <Check className="size-3.5" aria-hidden="true" />
                  ) : null}
                  {step.current && timeline.terminated ? (
                    <X className="size-3.5" aria-hidden="true" />
                  ) : null}
                  {step.label}
                </span>
                {index < timeline.steps.length - 1 ? (
                  <span aria-hidden="true" className="text-ink-300">
                    →
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </section>

        {/* Line items */}
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-ink-900">Items ({order.items.length})</h3>
          <ul className="divide-y divide-gray-100">
            {order.items.map((item) => (
              <OrderItemRow key={item.id} item={item} />
            ))}
          </ul>
        </section>

        {/* Financial summary */}
        <section className="flex flex-col gap-1 rounded-xl border border-gray-100 bg-gray-50/70 p-4 text-sm">
          <div className="flex justify-between text-ink-600">
            <span>Subtotal</span>
            <span>{formatTaka(subtotal + itemDiscount)}</span>
          </div>
          {itemDiscount > 0 ? (
            <div className="flex justify-between text-accent-500">
              <span>Discount</span>
              <span>−{formatTaka(itemDiscount)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-ink-600">
            <span>Shipping</span>
            <span>{formatTaka(order.shippingCharge)}</span>
          </div>
          <div className="mt-1 flex justify-between border-t border-gray-200 pt-2 text-base font-bold text-ink-900">
            <span>Grand total</span>
            <span>{formatTaka(grandTotal)}</span>
          </div>
        </section>
      </div>
    </Modal>
  );
}
