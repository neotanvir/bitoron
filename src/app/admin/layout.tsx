import type { Metadata } from "next";
import AdminGuard from "@/components/admin/AdminGuard";
import AdminShell from "@/components/admin/AdminShell";
import { AdminStoreProvider } from "@/lib/admin/store";
import { getAdminRepositories } from "@/lib/admin";

export const metadata: Metadata = {
  title: "Admin | Bitoron.bd",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { notifications } = getAdminRepositories();
  const unread = await notifications.countUnread("usr_admin");

  return (
    <AdminGuard>
      <AdminStoreProvider>
        <AdminShell unreadCount={unread}>{children}</AdminShell>
      </AdminStoreProvider>
    </AdminGuard>
  );
}
