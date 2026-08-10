import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import RoleManagementTable from "@/components/admin/settings/RoleManagementTable";
import { requireRole } from "@/lib/auth/serverAuth";
import { getRoleAssignableUsersAction } from "@/app/actions/admin/roleActions";

export const metadata: Metadata = {
  title: "Roles | Bitoron.bd Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * SUPER_ADMIN-only. Not reachable via the layout's `["ADMIN","SUPER_ADMIN","MANAGER"]`
 * gate alone — re-checked here so an ADMIN or MANAGER hitting this URL directly
 * is redirected, not shown a broken/empty role-management screen.
 */
export default async function AdminRolesPage() {
  let admin;
  try {
    admin = await requireRole(["SUPER_ADMIN"]);
  } catch {
    redirect("/admin");
  }

  const result = await getRoleAssignableUsersAction();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Roles"
        description="Grant, change, or revoke a user's role. Changing a role immediately signs that user out of every device."
      />
      <RoleManagementTable initialUsers={result.users} currentUserId={admin.id} />
    </div>
  );
}
