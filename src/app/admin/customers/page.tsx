import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UsersManager from "@/components/admin/users/UsersManager";
import { getAdminUsersAction } from "@/app/actions/admin/userActions";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const result = await getAdminUsersAction();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Users" description="Manage customer and reseller accounts." />
      <UsersManager initialUsers={result.users} />
    </div>
  );
}
