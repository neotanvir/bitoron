import AdminPageHeader from "@/components/admin/AdminPageHeader";
import NotificationsManager from "@/components/admin/notifications/NotificationsManager";
import { getAdminNotificationsAction } from "@/app/actions/admin/notificationActions";

export const metadata = {
  title: "Notifications | Bitoron.bd Admin",
};

export default async function AdminNotificationsPage() {
  const res = await getAdminNotificationsAction();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Notifications" description="Order, inventory, and account activity for your admin account." />
      <NotificationsManager initialNotifications={res.notifications} />
    </div>
  );
}
