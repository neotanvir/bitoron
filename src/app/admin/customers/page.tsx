import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar, { FilterSelect } from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatDate, getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { User } from "@/lib/database";

const PAGE_SIZE = 10;

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const result = await repos.users.findMany({ pagination: { page, pageSize: PAGE_SIZE } });

  const columns: Column<User>[] = [
    {
      header: "Customer",
      cell: (customer) => (
        <div>
          <p className="font-medium text-ink-900">{customer.name}</p>
          <p className="text-xs text-ink-400">{customer.email}</p>
        </div>
      ),
    },
    { header: "Phone", hideOnMobile: true, cell: (customer) => customer.phone ?? "—" },
    { header: "Joined", hideOnMobile: true, cell: (customer) => formatDate(customer.createdAt) },
    { header: "Status", cell: (customer) => <Badge tone={statusTone(customer.status)}>{humanizeStatus(customer.status)}</Badge> },
    {
      header: "",
      align: "right",
      cell: () => <ActionMenu items={[{ label: "View", disabled: true }, { label: "Suspend", danger: true, disabled: true }]} />,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Customers" description="Everyone who has an account." />
      <FilterBar search={<SearchBar placeholder="Search customers…" />}>
        <FilterSelect label="Status" options={["Active", "Inactive", "Suspended"]} />
      </FilterBar>
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(customer) => customer.id}
        emptyTitle="No customers found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/customers" />
    </div>
  );
}
