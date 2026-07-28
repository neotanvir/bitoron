"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReferralTracker } from "@/lib/hooks/useReferralTracker";
import { Loader2, ShoppingCart } from "lucide-react";
import Button from "@/components/ui/Button";
import TextField from "@/components/ui/TextField";
import EmptyState from "@/components/ui/EmptyState";
import Skeleton from "@/components/ui/Skeleton";
import CheckoutProgress, { type CheckoutStep } from "@/components/checkout/CheckoutProgress";
import ContactInfoForm from "@/components/checkout/ContactInfoForm";
import ShippingAddressForm from "@/components/checkout/ShippingAddressForm";
import DeliveryMethodSelector from "@/components/checkout/DeliveryMethodSelector";
import PaymentMethodSelector from "@/components/checkout/PaymentMethodSelector";
import CouponInput from "@/components/checkout/CouponInput";
import OrderSummary from "@/components/checkout/OrderSummary";
import { useCart } from "@/components/cart/CartProvider";
import { useAuth } from "@/components/auth/AuthProvider";
import { useOrderStore } from "@/components/orders/OrderStoreProvider";
import { checkoutResellerOptions } from "@/lib/orders/checkoutResellers";
import { fromPlacedOrder } from "@/lib/orders";
import { submitStorefrontOrderAction } from "@/app/actions/storefront/checkoutActions";
import {
  calculateDeliveryCharge,
  getStoredDeliveryConfig,
} from "@/lib/delivery";
import {
  applyCoupon,
  computeOrderTotals,
  couponDiscountFor,
  createOrder,
  createSessionOrderStorage,
  getPaymentMethod,
  paymentMethods,
  validateInformationStep,
  DEFAULT_DELIVERY_METHOD_ID,
  DEFAULT_PAYMENT_METHOD_ID,
  type CheckoutFormState,
  type ContactInfo,
  type CouponResult,
  type DeliveryMethodId,
  type FieldErrors,
  type PaymentMethodId,
  type ShippingAddress,
} from "@/lib/checkout";

const STEPS: CheckoutStep[] = [
  { id: "information", label: "Information" },
  { id: "delivery", label: "Delivery" },
  { id: "payment", label: "Payment" },
];

function createInitialForm(): CheckoutFormState {
  return {
    contact: { fullName: "", email: "", phone: "" },
    address: { line1: "", line2: "", city: "", district: "", postcode: "" },
    deliveryMethodId: DEFAULT_DELIVERY_METHOD_ID,
    paymentMethodId: DEFAULT_PAYMENT_METHOD_ID,
    coupon: null,
  };
}

export default function CheckoutClient() {
  const router = useRouter();
  const { items, totals, isEmpty, hydrated, clear } = useCart();
  const { user } = useAuth();
  const { add: addOrder } = useOrderStore();
  const orderStorageRef = useRef(createSessionOrderStorage());

  const [form, setForm] = useState<CheckoutFormState>(createInitialForm);
  const [stepIndex, setStepIndex] = useState(0);
  const [contactErrors, setContactErrors] = useState<FieldErrors<ContactInfo>>({});
  const [addressErrors, setAddressErrors] = useState<FieldErrors<ShippingAddress>>({});
  const [submitting, setSubmitting] = useState(false);
  const { activeRefCode } = useReferralTracker();
  /** Optional reseller referral code input (private internal resolution). */
  const [referralCode, setReferralCode] = useState("");

  useEffect(() => {
    if (activeRefCode && !referralCode) {
      setReferralCode(activeRefCode);
    }
  }, [activeRefCode, referralCode]);

  const subtotal = totals.subtotal;
  const totalProfit = totals.totalProfit;
  const deliveryInfo = calculateDeliveryCharge(
    form.address.district,
    form.address.district ? form.address.city : undefined,
    getStoredDeliveryConfig(),
  );
  const deliveryFee = deliveryInfo.charge;
  const paymentMethod = getPaymentMethod(form.paymentMethodId);
  const discount = couponDiscountFor(form.coupon, subtotal);
  const orderTotals = computeOrderTotals(subtotal, totalProfit, deliveryFee, discount);

  const isLastStep = stepIndex === STEPS.length - 1;

  function updateContact(patch: Partial<ContactInfo>) {
    setForm((prev) => ({ ...prev, contact: { ...prev.contact, ...patch } }));
  }

  function updateAddress(patch: Partial<ShippingAddress>) {
    setForm((prev) => ({ ...prev, address: { ...prev.address, ...patch } }));
  }

  function setDelivery(id: DeliveryMethodId) {
    setForm((prev) => ({ ...prev, deliveryMethodId: id }));
  }

  function setPayment(id: PaymentMethodId) {
    setForm((prev) => ({ ...prev, paymentMethodId: id }));
  }

  function handleApplyCoupon(code: string): CouponResult {
    const result = applyCoupon(code, subtotal);
    if (result.ok) {
      setForm((prev) => ({ ...prev, coupon: result.coupon }));
    }
    return result;
  }

  function handleRemoveCoupon() {
    setForm((prev) => ({ ...prev, coupon: null }));
  }

  function goNext() {
    if (stepIndex === 0) {
      const validation = validateInformationStep(form.contact, form.address);
      setContactErrors(validation.contact);
      setAddressErrors(validation.address);
      if (!validation.valid) return;
    }
    setStepIndex((index) => Math.min(index + 1, STEPS.length - 1));
  }

  function goBack() {
    setStepIndex((index) => Math.max(index - 1, 0));
  }

  async function placeOrder() {
    setSubmitting(true);
    const order = createOrder({ form, items, subtotal, totalProfit });

    // 1. Submit to Server Action to persist in PostgreSQL & execute atomic inventory reservation & commission creation
    const serverResult = await submitStorefrontOrderAction({
      userId: user?.id ?? null,
      resellerId: null,
      idempotencyKey: `ord_chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      items: items.map((item) => ({
        productId: item.product.id,
        variantId: null,
        quantity: item.quantity,
      })),
      shippingAddress: {
        fullName: form.contact.fullName,
        phone: form.contact.phone,
        line1: form.address.line1,
        line2: form.address.line2,
        city: form.address.city,
        district: form.address.district,
        postcode: form.address.postcode,
      },
      couponCode: form.coupon?.code ?? null,
      paymentMethod: form.paymentMethodId === "sslcommerz" ? "SSLCOMMERZ" : "COD",
    });

    if (!serverResult.success) {
      console.warn("[Checkout] Server Action warning:", serverResult.error);
    }

    const code = referralCode.trim().toUpperCase();
    const selected = code
      ? checkoutResellerOptions.find(
          (reseller) => reseller.referralCode.toUpperCase() === code,
        )
      : undefined;
    const reseller = selected
      ? { id: selected.id, fullName: selected.fullName, referralCode: selected.referralCode }
      : null;

    orderStorageRef.current.saveLast(order);
    addOrder(
      fromPlacedOrder({ placed: order, customerId: user?.id ?? null, reseller }),
    );
    clear();
    router.push("/checkout/success");
  }

  if (!hydrated) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <Skeleton className="h-96 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  if (isEmpty && !submitting) {
    return (
      <EmptyState
        icon={ShoppingCart}
        title="Your cart is empty"
        description="Add products to your cart before checking out."
        action={<Button href="/products">Browse Products</Button>}
      />
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="flex flex-col gap-8">
        <CheckoutProgress steps={STEPS} currentIndex={stepIndex} />

        <div className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-6">
          {stepIndex === 0 && (
            <div className="flex flex-col gap-6">
              <ContactInfoForm
                value={form.contact}
                errors={contactErrors}
                onChange={updateContact}
              />
              <hr className="border-gray-100" />
              <ShippingAddressForm
                value={form.address}
                errors={addressErrors}
                onChange={updateAddress}
              />
              <hr className="border-gray-100" />
              <div className="flex flex-col gap-1">
                <TextField
                  label="Referral / Reseller Code (optional)"
                  value={referralCode}
                  onChange={(val) => setReferralCode(val.toUpperCase())}
                  placeholder="e.g. NUSRAT10"
                />
                <p className="text-xs text-ink-400">
                  If a reseller referred you, enter their referral code here.
                </p>
              </div>
            </div>
          )}

          {stepIndex === 1 && (
            <DeliveryMethodSelector
              methods={[
                {
                  id: "standard",
                  label: deliveryInfo.label,
                  description: "Doorstep delivery to your address",
                  fee: deliveryInfo.charge,
                  etaDays: deliveryInfo.eta,
                },
              ]}
              selectedId={form.deliveryMethodId}
              onSelect={setDelivery}
            />
          )}

          {stepIndex === 2 && (
            <PaymentMethodSelector
              methods={paymentMethods}
              selectedId={form.paymentMethodId}
              onSelect={setPayment}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          {stepIndex > 0 ? (
            <Button type="button" variant="secondary" onClick={goBack}>
              Back
            </Button>
          ) : (
            <Link
              href="/cart"
              className="text-sm font-semibold text-ink-500 hover:text-primary-600"
            >
              Back to cart
            </Link>
          )}

          {isLastStep ? (
            <Button
              type="button"
              size="lg"
              onClick={placeOrder}
              disabled={submitting || !paymentMethod.enabled}
              className="min-w-[180px]"
            >
              {submitting ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Processing your order...
                </span>
              ) : (
                "Place Order"
              )}
            </Button>
          ) : (
            <Button type="button" size="lg" onClick={goNext}>
              Continue
            </Button>
          )}
        </div>
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:h-fit">
        <div className="rounded-2xl border border-gray-100 bg-white p-5">
          <OrderSummary
            items={items}
            totals={orderTotals}
            deliveryLabel={deliveryInfo.label}
          />
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5">
          <p className="mb-3 text-sm font-semibold text-ink-900">Have a coupon?</p>
          <CouponInput
            coupon={form.coupon}
            onApply={handleApplyCoupon}
            onRemove={handleRemoveCoupon}
          />
        </div>
      </aside>
    </div>
  );
}
