import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar, { FilterSelect } from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDate, getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { Order } from "@/lib/database";

const PAGE_SIZE = 8;

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const [result, customers] = await Promise.all([
    repos.orders.query({ pagination: { page, pageSize: PAGE_SIZE } }),
    repos.users.findMany({ pagination: { page: 1, pageSize: 100 } }),
  ]);

  const customerName: Record<string, string> = {};
  for (const customer of customers.items) customerName[customer.id] = customer.name;

  const columns: Column<Order>[] = [
    { header: "Order", cell: (order) => <span className="font-medium text-ink-900">{order.orderNumber}</span> },
    { header: "Customer", hideOnMobile: true, cell: (order) => customerName[order.userId] ?? "Unknown" },
    { header: "Date", hideOnMobile: true, cell: (order) => formatDate(order.placedAt) },
    { header: "Total", align: "right", cell: (order) => formatTaka(order.grandTotal) },
    { header: "Status", cell: (order) => <Badge tone={statusTone(order.status)}>{humanizeStatus(order.status)}</Badge> },
    {
      header: "",
      align: "right",
      cell: () => (
        <ActionMenu
          items={[
            { label: "View", disabled: true },
            { label: "Update status", disabled: true },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Orders" description="Track and manage customer orders." />
      <FilterBar search={<SearchBar placeholder="Search orders…" />}>
        <FilterSelect
          label="Status"
          options={["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"]}
        />
      </FilterBar>
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(order) => order.id}
        emptyTitle="No orders found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/orders" />
    </div>
  );
}
