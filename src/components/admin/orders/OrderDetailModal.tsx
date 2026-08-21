"use client";

import { useState } from "react";
import Image from "next/image";
import { Truck } from "lucide-react";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import { COURIER_COMPANIES, humanizeOrderStatus } from "@/lib/admin";
import { getMediaUrl } from "@/lib/media";
import OrderTimelineView from "@/components/orders/OrderTimelineView";
import OrderNoteThread from "@/components/orders/OrderNoteThread";
import {
  orderGrandTotal,
  orderItemTotal,
  orderSubtotal,
  useProduct,
} from "@/lib/admin/store";
import type { AdminOrder } from "@/lib/admin/store";
import type { OrderStatus } from "@prisma/client";
import {
  verifyOrderDepositProofAction,
  settleFailedDeliveryAction,
  correctOrderStatusAction,
} from "@/app/actions/admin/orderActions";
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
  const [depositRemarks, setDepositRemarks] = useState("");

  const [settlingFailedDelivery, setSettlingFailedDelivery] = useState(false);
  const [failedDeliveryChargeInput, setFailedDeliveryChargeInput] = useState("80");

  async function handleSettleFailedDelivery() {
    const chargeNum = Math.max(0, Number(failedDeliveryChargeInput) || 0);
    setSettlingFailedDelivery(true);
    const result = await settleFailedDeliveryAction({
      orderId: order.id,
      failedDeliveryCharge: chargeNum,
    });
    setSettlingFailedDelivery(false);
    if (!result.success) {
      toastError(result.error ?? "Failed to settle failed delivery.");
      return;
    }
    success(
      `Failed delivery settled. Refund: ৳${result.refundAmount}${result.dueIncurred ? `, Outstanding Due: ৳${result.dueIncurred}` : ""}`,
    );
    onSaved?.();
  }

  async function handleVerifyDeposit(approve: boolean) {
    const remarks = depositRemarks.trim();
    // Mirrors the server-side rule: a rejection must always carry a reason.
    if (!approve && !remarks) {
      toastError("A remark/reason is required to reject a deposit proof.");
      return;
    }
    setVerifying(true);
    const result = await verifyOrderDepositProofAction({ orderId: order.id, approve, remarks });
    setVerifying(false);
    if (!result.success) {
      toastError(result.error ?? "Failed to update deposit proof.");
      return;
    }
    success(approve ? "Deposit proof verified" : "Deposit proof rejected");
    setDepositRemarks("");
    onSaved?.();
  }

  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [correctionTargetStatus, setCorrectionTargetStatus] = useState<OrderStatus>("PROCESSING");
  const [correctionReason, setCorrectionReason] = useState("");
  const [correctingStatus, setCorrectingStatus] = useState(false);

  async function handleCorrectStatus() {
    const reason = correctionReason.trim();
    if (reason.length < 5) {
      toastError("A valid correction reason (minimum 5 characters) is required.");
      return;
    }
    setCorrectingStatus(true);
    const result = await correctOrderStatusAction({
      orderId: order.id,
      targetStatus: correctionTargetStatus,
      reason,
    });
    setCorrectingStatus(false);
    if (!result.success) {
      toastError(result.error ?? "Failed to correct order status.");
      return;
    }
    success(`Order status corrected to ${humanizeOrderStatus(correctionTargetStatus)}.`);
    setShowCorrectionModal(false);
    setCorrectionReason("");
    onSaved?.();
  }

  const subtotal = orderSubtotal(order.items);
  const itemDiscount = order.items.reduce((sum, item) => sum + item.discount, 0);
  const grandTotal = orderGrandTotal(order);
  const courierName =
    COURIER_COMPANIES.find((c) => c.id === order.courier)?.name ?? order.courier ?? "—";

  const canCorrectStatus =
    order.financialStatus !== "SETTLED" && order.financialStatus !== "OUTSTANDING_DUE";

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
          {canCorrectStatus && (
            <Button
              variant="outline"
              onClick={() => setShowCorrectionModal(true)}
              className="!h-7 !px-2.5 !text-xs text-ink-600 hover:text-ink-900"
            >
              Correct status
            </Button>
          )}
          <span className="ml-auto text-xs text-ink-400">
            Updated {formatDate(new Date(order.updatedAt))}
          </span>
        </div>

        {/* Correction Modal */}
        {showCorrectionModal && (
          <Modal
            open
            onClose={() => setShowCorrectionModal(false)}
            size="md"
            title="Correct Order Status"
            description={`Reopen or operationally correct physical status for order #${order.orderNumber}.`}
            footer={
              <div className="flex justify-end gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setShowCorrectionModal(false)}
                  disabled={correctingStatus}
                >
                  Cancel
                </Button>
                <Button onClick={handleCorrectStatus} disabled={correctingStatus}>
                  Submit Correction
                </Button>
              </div>
            }
          >
            <div className="flex flex-col gap-4 py-2">
              <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200">
                <p className="font-semibold">Financial Safety Safeguard:</p>
                <p className="mt-0.5">
                  Operational status corrections are permitted ONLY on unsettled orders. If financial
                  settlement has already occurred, correction will be blocked.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="target-correction-status"
                  className="text-xs font-medium uppercase tracking-wide text-ink-400"
                >
                  Target Status
                </label>
                <select
                  id="target-correction-status"
                  value={correctionTargetStatus}
                  onChange={(e) => setCorrectionTargetStatus(e.target.value as OrderStatus)}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                >
                  <option value="PENDING">Pending (Reopen Order)</option>
                  <option value="HOLD_APPLIED">Approved (Hold Applied)</option>
                  <option value="PROCESSING">Processing</option>
                  <option value="SHIPPED">In Transit (Shipped)</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="RETURNED">Delivery Failed (Returned)</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="correction-reason"
                  className="text-xs font-medium uppercase tracking-wide text-ink-400"
                >
                  Mandatory Reason for Correction
                </label>
                <textarea
                  id="correction-reason"
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  rows={3}
                  placeholder="Explain why the operational status is being corrected (e.g. Accidental cancellation click; customer requested fulfillment resumption)"
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                />
              </div>
            </div>
          </Modal>
        )}

        {/* Customer + fulfillment details */}
        <dl className="grid gap-4 rounded-xl border border-gray-100 bg-gray-50/70 p-4 sm:grid-cols-2">
          <Field label="Customer">{order.customerName || "—"}</Field>
          <Field label="Phone">{order.phone || "—"}</Field>
          <Field label="Email">{order.email || "—"}</Field>
          <Field label="Source">{humanizeStatus(order.source)}</Field>
          <Field label="Reseller">{order.resellerName || "—"}</Field>
          <Field label="Reseller code">{order.resellerCode || "—"}</Field>
          {order.resellerId && (
            <>
              <Field label="Store">{order.resellerStoreName || "—"}</Field>
              <Field label="Reseller phone">{order.resellerPhone || "—"}</Field>
              <Field label="Reseller email">{order.resellerEmail || "—"}</Field>
              <Field label="Security deposit (funded)">
                {order.depositStatus === "VERIFIED" ? (
                  <Badge tone="green">Verified</Badge>
                ) : (
                  <Badge tone="amber">Pending</Badge>
                )}
              </Field>
            </>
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
        </dl>

        {/* Security Deposit Review — the admin control surface for a
            reseller order's deposit proof (Phase 2B-5.2). Verification and
            rejection only update proof state + the recorded deposit amount;
            money movement is deliberately left to later phases. */}
        {order.depositProofStatus && order.depositProofStatus !== "NOT_REQUIRED" && (
          <section className="flex flex-col gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-ink-900">Security Deposit Review</h3>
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
            </div>

            <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2">
              <span className="text-xs font-semibold text-ink-500">Required Security Deposit</span>
              <span className="text-sm font-extrabold text-ink-900">
                {order.requiredSecurityDeposit != null
                  ? formatTaka(order.requiredSecurityDeposit)
                  : "—"}
              </span>
            </div>

            {/* Payment proof image — uploaded via the reseller's proof flow.
                An image is recommended but NOT required; render the absence
                explicitly so the reviewer never wonders. */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-ink-400">
                Payment Proof Image
              </span>
              {order.depositProofUrl ? (
                <div className="flex items-center gap-3 rounded-lg bg-white p-2">
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-50">
                    <Image
                      src={order.depositProofUrl}
                      alt="Payment proof"
                      fill
                      unoptimized
                      sizes="64px"
                      className="object-cover"
                    />
                  </div>
                  <a
                    href={order.depositProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-primary-600 underline"
                  >
                    Open full image
                  </a>
                </div>
              ) : (
                <p className="rounded-lg bg-white px-3 py-2 text-xs italic text-ink-400">
                  No image submitted — review the transaction details below.
                </p>
              )}
            </div>

            {/* Transaction details as entered by the reseller (bKash/TrxID/etc.) */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-ink-400">
                Transaction Details
              </span>
              <p className="whitespace-pre-wrap rounded-lg bg-white px-3 py-2 text-xs text-ink-800">
                {order.depositProofNote?.trim() || "—"}
              </p>
            </div>

            {/* Admin remarks — required when rejecting, shown to the reseller
                (rejection email + order timeline). */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="deposit-proof-remarks"
                className="text-xs font-medium uppercase tracking-wide text-ink-400"
              >
                Admin Remarks {order.depositProofStatus === "SUBMITTED" && "(required to reject)"}
              </label>
              {order.depositProofStatus === "SUBMITTED" ? (
                <textarea
                  id="deposit-proof-remarks"
                  value={depositRemarks}
                  onChange={(e) => setDepositRemarks(e.target.value)}
                  rows={2}
                  placeholder="e.g. TrxID confirmed with bKash statement"
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                />
              ) : (
                <p className="whitespace-pre-wrap rounded-lg bg-white px-3 py-2 text-xs text-ink-600">
                  {order.depositProofRemarks?.trim() || "—"}
                </p>
              )}
            </div>

            {order.depositProofStatus === "SUBMITTED" && (
              <div className="flex gap-2">
                <Button
                  onClick={() => handleVerifyDeposit(true)}
                  disabled={verifying}
                  className="!h-9 !px-4 !text-xs"
                >
                  Verify Proof
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => handleVerifyDeposit(false)}
                  disabled={verifying}
                  className="!h-9 !px-4 !text-xs"
                >
                  Reject Proof
                </Button>
              </div>
            )}
          </section>
        )}

        {/* Failed Delivery Settlement (Phase 2B-5.3) — only relevant once a
            delivery has actually failed/returned; showing this during normal
            processing (PENDING/PROCESSING/SHIPPED) confused resellers and
            admins into thinking every order needed "settlement". */}
        {order.resellerId && order.status === "RETURNED" && (
          <section className="flex flex-col gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink-900">Failed Delivery & Deposit Settlement</h3>
              {order.financialStatus === "SETTLED" ? (
                <Badge tone="green">Settled</Badge>
              ) : order.financialStatus === "OUTSTANDING_DUE" ? (
                <Badge tone="red">Outstanding Due</Badge>
              ) : (
                <Badge tone="amber">Pending Settlement</Badge>
              )}
            </div>

            {order.financialStatus === "SETTLED" || order.financialStatus === "OUTSTANDING_DUE" ? (
              <div className="grid gap-2 rounded-lg bg-white p-3 text-xs text-ink-700 sm:grid-cols-3">
                <div>
                  <span className="text-ink-400">Security Deposit:</span>{" "}
                  <span className="font-semibold text-ink-900">{formatTaka(order.requiredSecurityDeposit ?? 200)}</span>
                </div>
                <div>
                  <span className="text-ink-400">Failed Delivery Charge:</span>{" "}
                  <span className="font-semibold text-ink-900">{formatTaka(order.deliveryCost ?? 0)}</span>
                </div>
                <div>
                  <span className="text-ink-400">Deposit Refunded:</span>{" "}
                  <span className="font-semibold text-success-600">{formatTaka(order.depositRefund ?? 0)}</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="failed-delivery-charge-input" className="text-xs font-medium uppercase tracking-wide text-ink-400">
                    Failed Delivery Charge (৳)
                  </label>
                  <input
                    id="failed-delivery-charge-input"
                    type="number"
                    min="0"
                    value={failedDeliveryChargeInput}
                    onChange={(e) => setFailedDeliveryChargeInput(e.target.value)}
                    placeholder="80"
                    className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                  />
                </div>

                {(() => {
                  const reqDeposit = order.requiredSecurityDeposit ?? 200;
                  const chargeNum = Math.max(0, Number(failedDeliveryChargeInput) || 0);
                  const calcRefund = Math.max(0, reqDeposit - chargeNum);
                  const calcDue = Math.max(0, chargeNum - reqDeposit);
                  return (
                    <div className="flex flex-col gap-1 rounded-lg bg-white p-3 text-xs">
                      <div className="flex justify-between text-ink-600">
                        <span>Security Deposit:</span>
                        <span className="font-semibold text-ink-900">{formatTaka(reqDeposit)}</span>
                      </div>
                      <div className="flex justify-between text-ink-600">
                        <span>Failed Delivery Charge:</span>
                        <span className="font-semibold text-ink-900">{formatTaka(chargeNum)}</span>
                      </div>
                      <div className="mt-1 flex justify-between border-t border-gray-100 pt-1 font-bold">
                        <span>Refund to Reseller:</span>
                        <span className="text-success-600">{formatTaka(calcRefund)}</span>
                      </div>
                      {calcDue > 0 && (
                        <div className="flex justify-between font-bold text-red-600">
                          <span>Outstanding Due Incurred:</span>
                          <span>{formatTaka(calcDue)}</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="flex justify-end">
                  <Button onClick={handleSettleFailedDelivery} disabled={settlingFailedDelivery} className="!h-9 !px-4 !text-xs">
                    {settlingFailedDelivery ? "Settling…" : "Settle Failed Delivery"}
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Timeline — real OrderTimeline history (Phase 3A), not a synthetic position indicator */}
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-bold text-ink-900">Order timeline</h3>
          <OrderTimelineView orderId={order.id} />
        </section>

        {/* Conversation — structured thread (Phase 3A), replaces the old flattened notes text */}
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-bold text-ink-900">Conversation</h3>
          <OrderNoteThread orderId={order.id} viewerIsAdminTier />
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
