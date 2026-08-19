"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Loader2, Phone, MapPin, Package, Truck, ShieldAlert, MessageSquare } from "lucide-react";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDate, humanizeOrderStatus } from "@/lib/admin";
import OrderTimelineView from "@/components/orders/OrderTimelineView";
import OrderNoteThread from "@/components/orders/OrderNoteThread";
import {
  getResellerOrderDetailAction,
  type ResellerOrderDetailData,
} from "@/app/actions/reseller/orderActions";

interface ResellerOrderDetailModalProps {
  orderId: string;
  onClose: () => void;
}

export default function ResellerOrderDetailModal({ orderId, onClose }: ResellerOrderDetailModalProps) {
  const [order, setOrder] = useState<ResellerOrderDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getResellerOrderDetailAction(orderId).then((res) => {
      if (!active) return;
      setLoading(false);
      if (!res.success || !res.order) {
        setError(res.error || "Failed to load order details.");
        return;
      }
      setOrder(res.order);
    });
    return () => {
      active = false;
    };
  }, [orderId]);

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={order ? `Order ${order.orderNumber}` : "Order Details"}
      description={order ? `Placed on ${formatDate(new Date(order.placedAt))}` : undefined}
      footer={
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-ink-500">
          <Loader2 className="mr-2 size-5 animate-spin text-primary-600" aria-hidden="true" />
          Loading customer order details…
        </div>
      ) : error || !order ? (
        <div className="rounded-xl bg-red-50 p-4 text-xs font-medium text-red-600">
          {error || "Order not found."}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Header Status Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gray-50/80 p-4 border border-gray-100">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(order.status)}>
                {humanizeOrderStatus(order.status)}
              </Badge>
              <Badge tone={statusTone(order.financialStatus)}>
                {humanizeStatus(order.financialStatus)}
              </Badge>
              <Badge tone="blue">
                {order.paymentMethod === "COD" || order.paymentMethod === "CASH_ON_DELIVERY"
                  ? "Cash on Delivery"
                  : order.paymentMethod}
              </Badge>
            </div>
            <div className="text-xs text-ink-500 font-medium">
              Reseller Profit:{" "}
              <span className="font-extrabold text-success-600 text-sm">
                {formatTaka(order.resellerProfit)}
              </span>
            </div>
          </div>

          {/* Customer & Delivery Information */}
          {order.shippingAddress && (
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-400 mb-3">
                <MapPin className="size-4 text-primary-600" aria-hidden="true" />
                Customer & Delivery Address
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div>
                  <p className="font-bold text-ink-900 text-sm">{order.shippingAddress.fullName}</p>
                  <a
                    href={`tel:${order.shippingAddress.phone}`}
                    className="inline-flex items-center gap-1 mt-1 font-semibold text-primary-600 hover:underline"
                  >
                    <Phone className="size-3" aria-hidden="true" />
                    {order.shippingAddress.phone}
                  </a>
                </div>
                <div className="text-ink-700 space-y-0.5">
                  <p>{order.shippingAddress.line1}</p>
                  {order.shippingAddress.line2 && <p>{order.shippingAddress.line2}</p>}
                  <p>
                    {order.shippingAddress.city}, {order.shippingAddress.district}
                    {order.shippingAddress.postcode ? ` - ${order.shippingAddress.postcode}` : ""}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Ordered Products Table */}
          <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-400 mb-3">
              <Package className="size-4 text-primary-600" aria-hidden="true" />
              Ordered Products ({order.items.length})
            </h3>
            <ul className="divide-y divide-gray-100">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-start gap-3 py-3 text-xs">
                  <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-gray-50 border border-gray-100 mt-0.5">
                    {item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt={item.productName}
                        fill
                        unoptimized
                        sizes="48px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-300">
                        <Package className="size-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-bold text-ink-900 leading-tight">{item.productName}</p>
                    {item.sku && <p className="text-ink-400 font-mono text-[11px]">SKU: {item.sku}</p>}
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-ink-600">
                      <span>Base Price: <strong className="text-ink-800">{formatTaka(item.unitCost)}</strong></span>
                      <span className="text-gray-300">|</span>
                      <span>Selling Price: <strong className="text-ink-800">{formatTaka(item.sellingPrice)}</strong></span>
                      <span className="text-gray-300">|</span>
                      <span>Qty: <strong className="text-ink-800">{item.quantity}</strong></span>
                    </div>
                  </div>
                  <div className="text-right text-xs shrink-0 pl-2">
                    <p className="font-bold text-ink-900">{formatTaka(item.lineTotal)}</p>
                    <p className="text-[11px] font-semibold text-success-600">
                      Profit: {formatTaka(item.resellerProfit)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Financial Summary & Courier Row */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Courier Tracking */}
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-400 mb-3">
                <Truck className="size-4 text-primary-600" aria-hidden="true" />
                Courier Shipping Status
              </h3>
              {order.courierTracking ? (
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-ink-900">
                    Courier: {order.courierTracking.courierName || "Assigned"}
                  </p>
                  <p className="text-ink-600">
                    Tracking #:{" "}
                    <span className="font-mono font-bold text-ink-900">
                      {order.courierTracking.trackingNumber || "N/A"}
                    </span>
                  </p>
                  {order.courierTracking.status && (
                    <Badge tone="blue">{order.courierTracking.status}</Badge>
                  )}
                </div>
              ) : (
                <p className="text-xs text-ink-400">Courier assignment pending.</p>
              )}

              {/* Deposit Proof Status — explicit state vocabulary (display
                  only). NOT_REQUIRED must never read as "Verified": it means
                  no proof was needed (wallet covers the requirement), which
                  is a completely different message than admin approval. */}
              <div className="mt-4 pt-3 border-t border-gray-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 font-semibold text-ink-700">
                    <ShieldAlert className="size-3.5 text-amber-600" />
                    Security Deposit:
                  </span>
                  <Badge
                    tone={
                      order.depositProof.status === "VERIFIED"
                        ? "green"
                        : order.depositProof.status === "REJECTED"
                          ? "red"
                          : order.depositProof.status === "NOT_REQUIRED"
                            ? "blue"
                            : "amber"
                    }
                  >
                    {order.depositProof.status === "NOT_REQUIRED"
                      ? "Not Required"
                      : order.depositProof.status === "PENDING_SUBMISSION"
                        ? "Deposit Required"
                        : order.depositProof.status === "SUBMITTED"
                          ? "Waiting for Verification"
                          : order.depositProof.status === "VERIFIED"
                            ? "Verified"
                            : "Rejected"}
                  </Badge>
                </div>
                {order.depositProof.status === "NOT_REQUIRED" && (
                  <p className="mt-1 text-[11px] text-ink-500 italic">
                    Covered by wallet balance — no proof needed
                  </p>
                )}
                {order.depositProof.remarks && (
                  <p className="mt-1 text-[11px] text-ink-500 italic">
                    Remarks: {order.depositProof.remarks}
                  </p>
                )}
              </div>
            </div>

            {/* Financial Summary */}
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm flex flex-col justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-400 mb-3">
                Financial Summary
              </h3>
              {order.status === "RETURNED" ? (
                <div className="space-y-2 text-xs">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-red-600">Failed Delivery</p>
                  <div className="flex justify-between text-ink-600">
                    <span>Security Deposit</span>
                    <span>{formatTaka(order.securityDeposit)}</span>
                  </div>
                  <div className="flex justify-between text-ink-600">
                    <span>Failed Delivery Charge</span>
                    <span>{formatTaka(order.deliveryCost)}</span>
                  </div>
                  <div className="flex justify-between rounded-xl bg-success-50/60 p-2 font-extrabold text-success-700 border border-success-100">
                    <span>Returned to Wallet</span>
                    <span>{formatTaka(order.depositRefund)}</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-ink-600">
                    <span>Subtotal</span>
                    <span>{formatTaka(order.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-ink-600">
                    <span>Delivery Charge</span>
                    <span>{formatTaka(order.shippingTotal)}</span>
                  </div>
                  {order.discountTotal > 0 && (
                    <div className="flex justify-between text-accent-500 font-medium">
                      <span>Discount</span>
                      <span>−{formatTaka(order.discountTotal)}</span>
                    </div>
                  )}
                  {order.securityDeposit > 0 && (
                    <div className="flex justify-between text-ink-600">
                      <span>Security Deposit Held</span>
                      <span>{formatTaka(order.securityDeposit)}</span>
                    </div>
                  )}
                  {order.depositRefund > 0 && (
                    <div className="flex justify-between text-ink-600">
                      <span>Security Deposit Return</span>
                      <span>{formatTaka(order.depositRefund)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-gray-100 pt-2 text-sm font-bold text-ink-900">
                    <span>Grand Total</span>
                    <span>{formatTaka(order.grandTotal)}</span>
                  </div>
                  <div className="flex justify-between rounded-xl bg-success-50/60 p-2 text-xs font-extrabold text-success-700 border border-success-100">
                    <span>Your Net Profit</span>
                    <span>{formatTaka(order.resellerProfit)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Timeline & Conversation Threads */}
          <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm space-y-6">
            <section className="flex flex-col gap-3">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-400">
                Order Timeline
              </h3>
              <OrderTimelineView orderId={order.id} />
            </section>

            <section className="flex flex-col gap-3 border-t border-gray-100 pt-5">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-400">
                <MessageSquare className="size-4 text-primary-600" aria-hidden="true" />
                Order Conversation & Notes
              </h3>
              <OrderNoteThread orderId={order.id} />
            </section>
          </div>
        </div>
      )}
    </Modal>
  );
}
