"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ShieldAlert, UserRound } from "lucide-react";
import Button from "@/components/ui/Button";
import Skeleton from "@/components/ui/Skeleton";
import OrderSummary from "@/components/checkout/OrderSummary";
import { formatTaka } from "@/lib/format";
import { createSessionOrderStorage, type PlacedOrder } from "@/lib/checkout";
import { getLatestCustomerOrderAction, setCheckoutAccountPasswordAction } from "@/app/actions/storefront/checkoutActions";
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

function AccountCreatedBanner({ orderNumber, phone, setupToken }: { orderNumber: string; phone: string; setupToken?: string }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [setPasswordSuccess, setSetPasswordSuccess] = useState(false);

  async function handleSetPassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!setupToken) {
      setErrorMsg("Password setup link is invalid or expired.");
      return;
    }
    if (!password || password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setLoading(true);
    const res = await setCheckoutAccountPasswordAction({
      orderNumber,
      phone,
      password,
      confirmPassword,
      setupToken,
    });
    setLoading(false);

    if (!res.success) {
      setErrorMsg(res.error || "Failed to set password.");
      return;
    }

    setSetPasswordSuccess(true);
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-primary-200 bg-primary-50/60 p-6 shadow-sm">
      <div className="flex items-center gap-2 text-primary-900">
        <CheckCircle2 className="size-5 shrink-0 text-primary-600" aria-hidden="true" />
        <h2 className="text-base font-bold">Your Bitoron Account Has Been Created!</h2>
      </div>

      <p className="text-sm leading-relaxed text-ink-700">
        Your account phone is <span className="font-bold text-ink-900">{phone}</span>. You can now log in anytime to track your orders and checkout faster.
      </p>

      {setPasswordSuccess ? (
        <div className="rounded-xl border border-success-200 bg-success-50 p-4 text-sm text-success-800">
          <p className="font-semibold">✓ Password set successfully!</p>
          <p className="mt-1 text-xs text-success-700">
            You can now log in with phone number <span className="font-semibold">{phone}</span> and your new password.
          </p>
          <div className="mt-3">
            <Button href="/login">
              Log In Now
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSetPassword} className="flex flex-col gap-3.5 rounded-xl border border-primary-100 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">
            Set Your Password
          </p>

          {errorMsg && (
            <div className="rounded-lg bg-accent-50 p-2.5 text-xs font-medium text-accent-700">
              {errorMsg}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-700">New Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-700">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={loading}>
              {loading ? "Saving Password..." : "Save Password"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function AccountExistsBanner() {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
      <div className="flex items-center gap-2 text-amber-900">
        <UserRound className="size-5 shrink-0 text-amber-600" aria-hidden="true" />
        <h2 className="text-base font-bold">Account Already Exists</h2>
      </div>
      <p className="text-sm leading-relaxed text-amber-900">
        An account already exists with this phone number. Please log in to continue — we&apos;ve
        placed this order on that existing account without creating a new one.
      </p>
      <div>
        <Button href="/login">Log In</Button>
      </div>
    </div>
  );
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

      {order.accountCreated && (
        <AccountCreatedBanner orderNumber={order.orderNumber} phone={order.contact.phone} setupToken={order.setupToken} />
      )}

      {order.accountExists && <AccountExistsBanner />}

      {resellerStatus?.isReseller && (
        <div className="flex flex-col gap-2 rounded-2xl border border-primary-100 bg-primary-50/50 p-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-5 shrink-0 text-primary-600" aria-hidden="true" />
            <h2 className="text-sm font-bold text-ink-900">Reseller Order — Action Needed</h2>
          </div>
          <p className="text-sm text-ink-700">
            Your order has been submitted successfully. To process and approve this order,
            please deposit the required security amount. After admin verification, the order
            status will be updated and you can track it from{" "}
            <span className="font-semibold">My Customer Orders</span>.
          </p>
          <p className="text-sm font-semibold text-ink-900">
            Required Security Deposit: {formatTaka(resellerStatus.requiredSecurityDeposit)}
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
