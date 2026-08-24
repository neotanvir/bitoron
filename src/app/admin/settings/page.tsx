import Link from "next/link";
import { ChevronRight, Mail, UserCircle } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SettingsManager from "@/components/admin/settings/SettingsManager";
import { getDeliveryChargesWithMeta } from "@/lib/delivery/settings";
import { getDefaultResellerSecurityDepositWithMeta } from "@/lib/reseller/depositSettings";
import { getResellerProfitClearanceDaysWithMeta } from "@/lib/reseller/profitSettings";
import { getOrderNotificationReceiverEmails } from "@/lib/notifications/orderReceiverSettings";

import { getSiteFooterContactInfo, getSiteIdentityInfo } from "@/lib/homepage/cmsSettings";
import { getMarketingStatsConfigWithMeta } from "@/lib/marketing/marketingStats";
import { getSeoAndTrackingConfigWithMeta } from "@/lib/seo/trackingSettings";
import { getThemeConfigWithMeta } from "@/lib/theme/themeSettings";

export default async function AdminSettingsPage() {
  const [
    { charges, updatedAt },
    resellerDeposit,
    profitClearance,
    orderNotificationReceivers,
    siteContactInfo,
    siteIdentityInfo,
    marketingStats,
    seoTracking,
    themeConfig,
  ] = await Promise.all([
    getDeliveryChargesWithMeta(),
    getDefaultResellerSecurityDepositWithMeta(),
    getResellerProfitClearanceDaysWithMeta(),
    getOrderNotificationReceiverEmails(),
    getSiteFooterContactInfo(),
    getSiteIdentityInfo(),
    getMarketingStatsConfigWithMeta(),
    getSeoAndTrackingConfigWithMeta(),
    getThemeConfigWithMeta(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Settings" description="Store identity, contact, and checkout options." />

      <Link
        href="/admin/settings/profile"
        className="flex items-center justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-6 transition-colors hover:border-primary-200 hover:bg-primary-50/40"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary-50 text-primary-600">
            <UserCircle className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-ink-900">Your Account</p>
            <p className="text-xs text-ink-500">Name, phone, email, and password for your own login.</p>
          </div>
        </div>
        <ChevronRight className="size-4 shrink-0 text-ink-400" aria-hidden="true" />
      </Link>

      <Link
        href="/admin/settings/email-templates"
        className="flex items-center justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-6 transition-colors hover:border-primary-200 hover:bg-primary-50/40"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary-50 text-primary-600">
            <Mail className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-ink-900">Email Templates</p>
            <p className="text-xs text-ink-500">Customize system email subjects, HTML bodies, and dynamic variable tokens.</p>
          </div>
        </div>
        <ChevronRight className="size-4 shrink-0 text-ink-400" aria-hidden="true" />
      </Link>

      <SettingsManager
        initialDeliveryCharges={charges}
        initialDeliveryUpdatedAt={updatedAt ? updatedAt.toISOString() : null}
        initialResellerDepositAmount={resellerDeposit.amount}
        initialResellerDepositUpdatedAt={resellerDeposit.updatedAt ? resellerDeposit.updatedAt.toISOString() : null}
        initialProfitClearanceDays={profitClearance.days}
        initialProfitClearanceUpdatedAt={profitClearance.updatedAt ? profitClearance.updatedAt.toISOString() : null}
        initialOrderNotificationReceivers={orderNotificationReceivers}
        initialContactInfo={siteContactInfo}
        initialIdentityInfo={siteIdentityInfo}
        initialMarketingStats={marketingStats.config}
        initialMarketingStatsUpdatedAt={marketingStats.updatedAt ? marketingStats.updatedAt.toISOString() : null}
        initialSeoTrackingConfig={seoTracking.config}
        initialSeoTrackingUpdatedAt={seoTracking.updatedAt ? seoTracking.updatedAt.toISOString() : null}
        initialThemeConfig={themeConfig.config}
        initialThemeUpdatedAt={themeConfig.updatedAt ? themeConfig.updatedAt.toISOString() : null}
      />
    </div>
  );
}
