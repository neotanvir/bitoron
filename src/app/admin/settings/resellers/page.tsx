import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ResellerDepositForm from "@/components/admin/settings/ResellerDepositForm";
import ProfitClearanceForm from "@/components/admin/settings/ProfitClearanceForm";
import MembershipPricingForm from "@/components/admin/settings/MembershipPricingForm";
import { getDefaultResellerSecurityDepositWithMeta } from "@/lib/reseller/depositSettings";
import { getResellerProfitClearanceDaysWithMeta } from "@/lib/reseller/profitSettings";
import { getMembershipPricingConfigWithMeta } from "@/lib/reseller/membershipPricing";

export const metadata = {
  title: "Reseller Finance Settings | Bitoron.bd Admin",
};

export default async function AdminResellerSettingsPage() {
  const [{ amount, updatedAt }, profitClearance, membershipPricing] = await Promise.all([
    getDefaultResellerSecurityDepositWithMeta(),
    getResellerProfitClearanceDaysWithMeta(),
    getMembershipPricingConfigWithMeta(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Reseller Finance Settings"
        description="Security deposit and profit clearance defaults for resellers. Individual resellers can still have a custom deposit amount set on their profile."
      />
      <ResellerDepositForm initialAmount={amount} initialUpdatedAt={updatedAt ? updatedAt.toISOString() : null} />
      <ProfitClearanceForm
        initialDays={profitClearance.days}
        initialUpdatedAt={profitClearance.updatedAt ? profitClearance.updatedAt.toISOString() : null}
      />
      <MembershipPricingForm
        initialConfig={membershipPricing.config}
        initialUpdatedAt={membershipPricing.updatedAt ? membershipPricing.updatedAt.toISOString() : null}
      />
    </div>
  );
}
