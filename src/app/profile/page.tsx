import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/serverAuth";
import CustomerDashboardClient from "@/components/account/CustomerDashboardClient";
import { getOwnProfileAction, getCustomerOrdersAction } from "@/app/actions/account/profileActions";

export const metadata: Metadata = {
  title: "Customer Dashboard & Account | Bitoron.bd",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Customer's canonical dashboard and account settings page. Integrates order
 * history, overview stats, personal profile form, and security settings in a
 * unified tabbed dashboard surface. Protected by `middleware.ts` `/profile`.
 */
export default async function ProfilePage() {
  try {
    await requireAuth();
  } catch {
    redirect("/login?redirectTo=/profile");
  }

  const [profileResult, ordersResult] = await Promise.all([
    getOwnProfileAction(),
    getCustomerOrdersAction(),
  ]);

  if (!profileResult.success || !profileResult.profile) {
    redirect("/");
  }

  return (
    <CustomerDashboardClient
      profile={profileResult.profile}
      initialOrders={ordersResult.orders || []}
    />
  );
}
