import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ResellerDepositForm from "@/components/admin/settings/ResellerDepositForm";
import { getDefaultResellerSecurityDepositWithMeta } from "@/lib/reseller/depositSettings";

export const metadata = {
  title: "Reseller Security Deposit | Bitoron.bd Admin",
};

export default async function AdminResellerSettingsPage() {
  const { amount, updatedAt } = await getDefaultResellerSecurityDepositWithMeta();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Reseller Security Deposit"
        description="Set the default required security deposit balance for resellers. Individual resellers can still have a custom amount set on their profile."
      />
      <ResellerDepositForm initialAmount={amount} initialUpdatedAt={updatedAt ? updatedAt.toISOString() : null} />
    </div>
  );
}
