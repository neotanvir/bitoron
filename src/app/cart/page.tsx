import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import Breadcrumb from "@/components/ui/Breadcrumb";
import CartView from "@/components/cart/CartView";
import { storefrontProductService } from "@/lib/services/storefrontProductService";
import { tryGetAuthenticatedUser } from "@/lib/auth/serverAuth";
import { isResellerVisibleRole } from "@/lib/auth/resellerRoles";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Shopping Cart | Bitoron.bd",
  description: "Review the products in your Bitoron.bd cart before you order.",
};

export default async function CartPage() {
  const identity = await tryGetAuthenticatedUser();
  const viewerIsReseller = isResellerVisibleRole(identity?.roles ?? []);
  const products = await storefrontProductService.getAllProducts(viewerIsReseller);
  const recommendations = products.slice(0, 4);

  return (
    <div className="py-8 sm:py-10">
      <Container className="flex flex-col gap-6">
        <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Cart" }]} />

        <div>
          <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">Shopping Cart</h1>
          <p className="mt-2 text-sm text-ink-500">
            Review your items and see your reseller profit before ordering.
          </p>
        </div>

        <CartView recommendations={recommendations} />
      </Container>
    </div>
  );
}
