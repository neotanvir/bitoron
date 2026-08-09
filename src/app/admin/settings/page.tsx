import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SettingsManager from "@/components/admin/settings/SettingsManager";
import { getDeliveryChargesWithMeta } from "@/lib/delivery/settings";
import { getDefaultResellerSecurityDepositWithMeta } from "@/lib/reseller/depositSettings";
import { getResellerProfitClearanceDaysWithMeta } from "@/lib/reseller/profitSettings";

export default async function AdminSettingsPage() {
  const [{ charges, updatedAt }, resellerDeposit, profitClearance] = await Promise.all([
    getDeliveryChargesWithMeta(),
    getDefaultResellerSecurityDepositWithMeta(),
    getResellerProfitClearanceDaysWithMeta(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Settings" description="Store identity, contact, and checkout options." />
      <SettingsManager
        initialDeliveryCharges={charges}
        initialDeliveryUpdatedAt={updatedAt ? updatedAt.toISOString() : null}
        initialResellerDepositAmount={resellerDeposit.amount}
        initialResellerDepositUpdatedAt={resellerDeposit.updatedAt ? resellerDeposit.updatedAt.toISOString() : null}
        initialProfitClearanceDays={profitClearance.days}
        initialProfitClearanceUpdatedAt={profitClearance.updatedAt ? profitClearance.updatedAt.toISOString() : null}
      />
    </div>
  );
}
