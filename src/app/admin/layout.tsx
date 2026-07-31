import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminGuard from "@/components/admin/AdminGuard";
import AdminShell from "@/components/admin/AdminShell";
import { AdminStoreProvider } from "@/lib/admin/store";
import { getAdminRepositories } from "@/lib/admin";
import { requireRole } from "@/lib/auth/serverAuth";

export const metadata: Metadata = {
  title: "Admin | Bitoron.bd",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let adminUser;
  try {
    adminUser = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);
  } catch {
    redirect("/login?redirectTo=/admin");
  }

  const { notifications } = getAdminRepositories();
  const unread = await notifications.countUnread(adminUser.id);

  return (
    <AdminGuard>
      <AdminStoreProvider>
        <AdminShell unreadCount={unread}>{children}</AdminShell>
      </AdminStoreProvider>
    </AdminGuard>
  );
}
