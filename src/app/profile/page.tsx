import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/serverAuth";
import CustomerDashboardClient from "@/components/account/CustomerDashboardClient";
import { getOwnProfileAction, getCustomerOrdersAction } from "@/app/actions/account/profileActions";

const PROFILE_TABS = ["overview", "orders", "profile", "security"] as const;
type ProfileTab = (typeof PROFILE_TABS)[number];

function resolveTab(tab?: string): ProfileTab {
  return PROFILE_TABS.includes(tab as ProfileTab) ? (tab as ProfileTab) : "overview";
}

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
export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  try {
    await requireAuth();
  } catch {
    redirect("/login?redirectTo=/profile");
  }

  const { tab } = await searchParams;

  const [profileResult, ordersResult] = await Promise.all([
    getOwnProfileAction(),
    getCustomerOrdersAction(),
  ]);

  if (!profileResult.success || !profileResult.profile) {
    redirect("/");
  }

  return (
    // `key` forces a remount when only the ?tab= param changes — the tab
    // state lives in useState, so a soft navigation between tabs would
    // otherwise keep showing the previous tab.
    <CustomerDashboardClient
      key={resolveTab(tab)}
      profile={profileResult.profile}
      initialOrders={ordersResult.orders || []}
      initialTab={resolveTab(tab)}
    />
  );
}
