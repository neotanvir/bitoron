import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UsersManager from "@/components/admin/users/UsersManager";

export default function AdminCustomersPage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Users" description="Manage customer and reseller accounts." />
      <UsersManager />
    </div>
  );
}
