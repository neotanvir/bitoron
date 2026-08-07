"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import Button from "@/components/ui/Button";
import Skeleton from "@/components/ui/Skeleton";
import OrderSummary from "@/components/checkout/OrderSummary";
import { formatTaka } from "@/lib/format";
import { createSessionOrderStorage, type PlacedOrder } from "@/lib/checkout";
import { getLatestCustomerOrderAction } from "@/app/actions/storefront/checkoutActions";
import { getResellerCheckoutStatusAction, type ResellerCheckoutStatus } from "@/app/actions/reseller/profileActions";

function formatOrderDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function OrderSuccess() {
  const [order, setOrder] = useState<PlacedOrder | null>(null);
  const [checked, setChecked] = useState(false);
  const [resellerStatus, setResellerStatus] = useState<ResellerCheckoutStatus | null>(null);

  useEffect(() => {
    let active = true;
    getLatestCustomerOrderAction()
      .then((dbOrder) => {
        if (!active) return;
        if (dbOrder) {
          setOrder(dbOrder);
        } else {
          const storage = createSessionOrderStorage();
          setOrder(storage.loadLast());
        }
        setChecked(true);
      })
      .catch(() => {
        if (!active) return;
        const storage = createSessionOrderStorage();
        setOrder(storage.loadLast());
        setChecked(true);
      });

    // Independent of the order fetch above — a guest/customer session
    // resolves to isReseller: false with no error, so this is safe to fire
    // unconditionally rather than gating it on the order lookup succeeding.
    getResellerCheckoutStatusAction()
      .then((status) => {
        if (active) setResellerStatus(status);
      })
      .catch(() => {
        if (active) setResellerStatus(null);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!checked) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <Skeleton className="mx-auto h-24 w-64" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-12 text-center">
        <h1 className="text-2xl font-bold text-ink-900">No recent order found</h1>
        <p className="text-sm text-ink-500">
          We couldn&apos;t find a recent order in this session. If you just placed one, it has
          still been recorded.
        </p>
        <Button href="/products">Browse Products</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-success-500/10 text-success-600">
          <CheckCircle2 className="size-9" aria-hidden="true" />
        </span>
        <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">Order Confirmed!</h1>
        <p className="text-sm text-ink-500">
          Thank you, {order.contact.fullName}. We&apos;ve received your order and will start
          processing it shortly.
        </p>
        <p className="text-sm text-ink-600">
          Order number{" "}
          <span className="font-bold text-ink-900">{order.orderNumber}</span>
          {" · "}
          {formatOrderDate(order.placedAt)}
        </p>
      </div>

      {resellerStatus?.isReseller && (
        <div className="flex flex-col gap-2 rounded-2xl border border-primary-100 bg-primary-50/50 p-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-5 shrink-0 text-primary-600" aria-hidden="true" />
            <h2 className="text-sm font-bold text-ink-900">Reseller Order — Action Needed</h2>
          </div>
          <p className="text-sm text-ink-700">
            Your order has been placed successfully.
          </p>
          <p className="text-sm text-ink-700">
            To process your order and receive approval status in{" "}
            <span className="font-semibold">My Customer Orders</span>, please maintain your
            required security deposit balance.
          </p>
          <p className="text-sm font-semibold text-ink-900">
            Required Security Deposit: {formatTaka(resellerStatus.requiredSecurityDeposit)}
          </p>
          <p className="text-sm text-ink-700">
            Please login to your Bitoron account to track your order status.
          </p>
        </div>
      )}

      <div className="grid gap-4 rounded-2xl border border-gray-100 bg-white p-5 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Delivery</p>
          <p className="text-sm font-medium text-ink-900">{order.deliveryMethod.label}</p>
          <p className="text-xs text-ink-500">Estimated {order.deliveryMethod.etaDays}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Payment</p>
          <p className="text-sm font-medium text-ink-900">{order.paymentMethod.label}</p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Ship to</p>
          <p className="text-sm font-medium text-ink-900">{order.contact.fullName}</p>
          <p className="text-xs text-ink-500">
            {[
              order.address.line1,
              order.address.line2,
              order.address.city,
              order.address.district,
              order.address.postcode,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          <p className="text-xs text-ink-500">{order.contact.phone}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white p-5">
        <OrderSummary
          items={order.items}
          totals={order.totals}
          deliveryLabel={order.deliveryMethod.label}
        />
      </div>

      <div className="flex items-center justify-center gap-4">
        <Button href="/products">Continue Shopping</Button>
        <Link href="/" className="text-sm font-semibold text-ink-500 hover:text-primary-600">
          Back to home
        </Link>
      </div>
    </div>
  );
}
