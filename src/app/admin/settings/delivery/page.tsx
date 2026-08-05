import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DeliveryChargesForm from "@/components/admin/settings/DeliveryChargesForm";
import { getDeliveryCharges } from "@/lib/delivery/settings";

export const metadata = {
  title: "Delivery Charges | Bitoron.bd Admin",
};

export default async function AdminDeliveryChargesPage() {
  const charges = await getDeliveryCharges();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Delivery Charges"
        description="Set the per-zone delivery fee charged at checkout. Changes apply to every new order immediately."
      />
      <DeliveryChargesForm initialCharges={charges} />
    </div>
  );
}
