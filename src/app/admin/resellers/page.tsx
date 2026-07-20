import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar, { FilterSelect } from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { Reseller } from "@/lib/database";

const PAGE_SIZE = 10;

export default async function AdminResellersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const [result, customers] = await Promise.all([
    repos.resellers.findMany({ pagination: { page, pageSize: PAGE_SIZE } }),
    repos.users.findMany({ pagination: { page: 1, pageSize: 100 } }),
  ]);

  const ownerName: Record<string, string> = {};
  for (const customer of customers.items) ownerName[customer.id] = customer.name;

  const columns: Column<Reseller>[] = [
    {
      header: "Store",
      cell: (reseller) => (
        <div>
          <p className="font-medium text-ink-900">{reseller.storeName ?? "—"}</p>
          <p className="text-xs text-ink-400">{ownerName[reseller.userId] ?? "Unknown"}</p>
        </div>
      ),
    },
    { header: "Commission", align: "right", hideOnMobile: true, cell: (reseller) => `${reseller.commissionRate}%` },
    { header: "Status", cell: (reseller) => <Badge tone={statusTone(reseller.status)}>{humanizeStatus(reseller.status)}</Badge> },
    {
      header: "",
      align: "right",
      cell: () => (
        <ActionMenu
          items={[
            { label: "View", disabled: true },
            { label: "Approve", disabled: true },
            { label: "Suspend", danger: true, disabled: true },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Resellers" description="Reseller accounts and their status." />
      <FilterBar search={<SearchBar placeholder="Search resellers…" />}>
        <FilterSelect label="Status" options={["Active", "Pending", "Suspended", "Rejected"]} />
      </FilterBar>
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(reseller) => reseller.id}
        emptyTitle="No resellers found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/resellers" />
    </div>
  );
}
