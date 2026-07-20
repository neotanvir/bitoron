import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar, { FilterSelect } from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDate, getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { Withdrawal } from "@/lib/database";

const PAGE_SIZE = 10;

export default async function AdminWithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const [result, resellers] = await Promise.all([
    repos.withdrawals.query({ pagination: { page, pageSize: PAGE_SIZE } }),
    repos.resellers.findMany({ pagination: { page: 1, pageSize: 100 } }),
  ]);

  const storeName: Record<string, string> = {};
  for (const reseller of resellers.items) storeName[reseller.id] = reseller.storeName ?? reseller.id;

  const columns: Column<Withdrawal>[] = [
    { header: "Reseller", cell: (w) => <span className="font-medium text-ink-900">{storeName[w.resellerId] ?? "Unknown"}</span> },
    { header: "Amount", align: "right", cell: (w) => formatTaka(w.amount) },
    { header: "Method", hideOnMobile: true, cell: (w) => humanizeStatus(w.method) },
    { header: "Requested", hideOnMobile: true, cell: (w) => formatDate(w.requestedAt) },
    { header: "Status", cell: (w) => <Badge tone={statusTone(w.status)}>{humanizeStatus(w.status)}</Badge> },
    {
      header: "",
      align: "right",
      cell: () => (
        <ActionMenu
          items={[
            { label: "Approve", disabled: true },
            { label: "Reject", danger: true, disabled: true },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Withdrawals" description="Reseller payout requests." />
      <FilterBar search={<SearchBar placeholder="Search withdrawals…" />}>
        <FilterSelect label="Status" options={["Requested", "Approved", "Processing", "Completed", "Rejected"]} />
      </FilterBar>
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(w) => w.id}
        emptyTitle="No withdrawals found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/withdrawals" />
    </div>
  );
}
