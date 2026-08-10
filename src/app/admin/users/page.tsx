import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import AdminUsersPortal from "@/components/admin/users/AdminUsersPortal";
import { requireRole } from "@/lib/auth/serverAuth";
import { getAdminUsersAction } from "@/app/actions/admin/userActions";

export const metadata: Metadata = {
  title: "Users | Bitoron.bd Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Admin User Management Portal. Role gating is inherited from
 * `admin/layout.tsx` (`["ADMIN","SUPER_ADMIN","MANAGER"]`); re-checked here
 * only to obtain the viewer's own roles, which the portal needs to decide
 * what to render (create button, role-change control, action visibility).
 * Every actual write is re-authorized server-side regardless of what the
 * UI shows — see `canManageUser` in `@/lib/admin/rbac`.
 */
export default async function AdminUsersPage() {
  let viewer;
  try {
    viewer = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);
  } catch {
    redirect("/login?redirectTo=/admin/users");
  }

  const result = await getAdminUsersAction();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Users"
        description="Every account on the platform — customers, resellers, and staff."
      />
      <AdminUsersPortal
        initialUsers={result.users}
        viewerId={viewer.id}
        viewerRoles={viewer.roles}
      />
    </div>
  );
}
