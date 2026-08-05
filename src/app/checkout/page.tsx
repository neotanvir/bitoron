import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import Breadcrumb from "@/components/ui/Breadcrumb";
import CheckoutClient from "@/components/checkout/CheckoutClient";
import { getDeliveryCharges } from "@/lib/delivery/settings";

export const metadata: Metadata = {
  title: "Checkout | Bitoron.bd",
  description: "Complete your Bitoron.bd order — contact, shipping, delivery, and payment.",
};

export default async function CheckoutPage() {
  const deliveryCharges = await getDeliveryCharges();

  return (
    <div className="py-8 sm:py-10">
      <Container className="flex flex-col gap-6">
        <Breadcrumb
          items={[
            { label: "Home", href: "/" },
            { label: "Cart", href: "/cart" },
            { label: "Checkout" },
          ]}
        />

        <div>
          <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">Checkout</h1>
          <p className="mt-2 text-sm text-ink-500">
            Enter your details and review your order before placing it.
          </p>
        </div>

        <CheckoutClient deliveryCharges={deliveryCharges} />
      </Container>
    </div>
  );
}
