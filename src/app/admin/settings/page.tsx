import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SettingsManager from "@/components/admin/settings/SettingsManager";
import { getDeliveryChargesWithMeta } from "@/lib/delivery/settings";

export default async function AdminSettingsPage() {
  const { charges, updatedAt } = await getDeliveryChargesWithMeta();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Settings" description="Store identity, contact, and checkout options." />
      <SettingsManager
        initialDeliveryCharges={charges}
        initialDeliveryUpdatedAt={updatedAt ? updatedAt.toISOString() : null}
      />
    </div>
  );
}
