import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Pagination from "@/components/admin/Pagination";
import ActionMenu from "@/components/admin/ActionMenu";
import { formatTaka } from "@/lib/format";
import { getAdminRepositories, parsePageParam } from "@/lib/admin";
import type { Wallet } from "@/lib/database";

const PAGE_SIZE = 10;

export default async function AdminWalletsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePageParam((await searchParams).page);
  const repos = getAdminRepositories();
  const [result, resellers] = await Promise.all([
    repos.wallets.findMany({ pagination: { page, pageSize: PAGE_SIZE } }),
    repos.resellers.findMany({ pagination: { page: 1, pageSize: 100 } }),
  ]);

  const storeName: Record<string, string> = {};
  for (const reseller of resellers.items) storeName[reseller.id] = reseller.storeName ?? reseller.id;

  const columns: Column<Wallet>[] = [
    { header: "Reseller", cell: (wallet) => <span className="font-medium text-ink-900">{storeName[wallet.resellerId] ?? "Unknown"}</span> },
    { header: "Available", align: "right", cell: (wallet) => formatTaka(wallet.balance) },
    { header: "Pending", align: "right", hideOnMobile: true, cell: (wallet) => formatTaka(wallet.pendingBalance) },
    {
      header: "",
      align: "right",
      cell: () => <ActionMenu items={[{ label: "View ledger", disabled: true }, { label: "Adjust", disabled: true }]} />,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Wallets" description="Reseller earnings balances." />
      <FilterBar search={<SearchBar placeholder="Search wallets…" />} />
      <DataTable
        columns={columns}
        rows={result.items}
        getRowId={(wallet) => wallet.id}
        emptyTitle="No wallets found"
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.total} baseHref="/admin/wallets" />
    </div>
  );
}
