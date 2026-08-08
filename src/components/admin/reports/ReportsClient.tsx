"use client";

import { useEffect, useState } from "react";
import { Banknote, PiggyBank, ShoppingBag, TrendingUp, Users, Wallet } from "lucide-react";
import DateRangePicker from "@/components/admin/DateRangePicker";
import DataTable, { type Column } from "@/components/admin/DataTable";
import Skeleton from "@/components/ui/Skeleton";
import { formatTaka } from "@/lib/format";
import { computeRange, type DateRange } from "@/lib/admin";
import {
  getSalesReportAction,
  getDailyReportAction,
  getBusinessReportAction,
  type SalesReportData,
  type DailyReportRow,
  type BusinessReportData,
  type OrderSourceFilter,
} from "@/app/actions/admin/reportActions";

type ReportTab = "sales" | "daily" | "business";

const TABS: { id: ReportTab; label: string }[] = [
  { id: "sales", label: "Sales Report" },
  { id: "daily", label: "Daily Report" },
  { id: "business", label: "Business Report" },
];

const SOURCE_OPTIONS: { value: OrderSourceFilter; label: string }[] = [
  { value: "ALL", label: "All Orders" },
  { value: "CUSTOMER", label: "Customer Orders" },
  { value: "RESELLER", label: "Reseller Orders" },
];

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-ink-500">{label}</span>
        <span className="flex size-9 items-center justify-center rounded-full bg-primary-50 text-primary-600">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="text-2xl font-bold text-ink-900">{value}</p>
    </div>
  );
}

export default function ReportsClient() {
  const [tab, setTab] = useState<ReportTab>("sales");
  const [range, setRange] = useState<DateRange>(() => computeRange("last30"));
  const [source, setSource] = useState<OrderSourceFilter>("ALL");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sales, setSales] = useState<SalesReportData | null>(null);
  const [daily, setDaily] = useState<DailyReportRow[] | null>(null);
  const [business, setBusiness] = useState<BusinessReportData | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const rangeInput = { start: range.start.toISOString(), end: range.end.toISOString() };

    async function load() {
      if (tab === "sales") {
        const result = await getSalesReportAction({ ...rangeInput, source });
        if (!active) return;
        if (result.success && result.data) setSales(result.data);
        else setError(result.error ?? "Failed to load sales report.");
      } else if (tab === "daily") {
        const result = await getDailyReportAction({ ...rangeInput, source });
        if (!active) return;
        if (result.success && result.data) setDaily(result.data);
        else setError(result.error ?? "Failed to load daily report.");
      } else {
        const result = await getBusinessReportAction(rangeInput);
        if (!active) return;
        if (result.success && result.data) setBusiness(result.data);
        else setError(result.error ?? "Failed to load business report.");
      }
      if (active) setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [tab, range, source]);

  const dailyColumns: Column<DailyReportRow>[] = [
    { header: "Date", cell: (r) => r.date },
    { header: "Orders", cell: (r) => r.orders, align: "right" },
    { header: "Revenue", cell: (r) => formatTaka(r.revenue), align: "right" },
    { header: "Product Cost", cell: (r) => formatTaka(r.productCost), align: "right", hideOnMobile: true },
    { header: "Gross Profit", cell: (r) => formatTaka(r.grossProfit), align: "right" },
    { header: "Delivery Cost", cell: (r) => formatTaka(r.deliveryCost), align: "right", hideOnMobile: true },
    { header: "Discounts", cell: (r) => formatTaka(r.discounts), align: "right", hideOnMobile: true },
    { header: "Net Profit", cell: (r) => formatTaka(r.netProfit), align: "right" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 rounded-lg border border-gray-200 bg-white p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                tab === t.id ? "bg-primary-600 text-white" : "text-ink-600 hover:bg-gray-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {tab !== "business" && (
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as OrderSourceFilter)}
              className="h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              {SOURCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
          <DateRangePicker value={range} onChange={setRange} />
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-accent-200 bg-accent-50 px-4 py-3 text-sm text-accent-700">
          {error}
        </p>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          {tab === "sales" && sales && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Wallet} label="Total Sales" value={formatTaka(sales.totalSales)} />
              <Stat icon={ShoppingBag} label="Number of Orders" value={String(sales.totalOrders)} />
              <Stat icon={Users} label="Customer Orders" value={String(sales.customerOrders)} />
              <Stat icon={TrendingUp} label="Reseller Orders" value={String(sales.resellerOrders)} />
            </div>
          )}

          {tab === "daily" && daily && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <Stat
                  icon={Wallet}
                  label="Revenue"
                  value={formatTaka(daily.reduce((s, r) => s + r.revenue, 0))}
                />
                <Stat
                  icon={TrendingUp}
                  label="Gross Profit"
                  value={formatTaka(daily.reduce((s, r) => s + r.grossProfit, 0))}
                />
                <Stat
                  icon={PiggyBank}
                  label="Net Profit"
                  value={formatTaka(daily.reduce((s, r) => s + r.netProfit, 0))}
                />
              </div>
              <DataTable
                columns={dailyColumns}
                rows={daily}
                getRowId={(r) => r.date}
                emptyTitle="No orders in this range"
              />
            </>
          )}

          {tab === "business" && business && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Wallet} label="Total Revenue" value={formatTaka(business.totalRevenue)} />
              <Stat
                icon={Users}
                label="Direct Customer Sales"
                value={formatTaka(business.directCustomerSales)}
              />
              <Stat
                icon={ShoppingBag}
                label="Reseller-Attributed Sales"
                value={formatTaka(business.resellerAttributedSales)}
              />
              <Stat
                icon={Banknote}
                label="Reseller Purchase Value"
                value={formatTaka(business.resellerPurchaseValue)}
              />
              <Stat icon={TrendingUp} label="Reseller Profit" value={formatTaka(business.resellerProfit)} />
              <Stat icon={PiggyBank} label="Platform Profit" value={formatTaka(business.platformProfit)} />
              <Stat
                icon={Wallet}
                label="Subscription Income"
                value={formatTaka(business.subscriptionIncome)}
              />
              <Stat
                icon={PiggyBank}
                label="Deposits Collected"
                value={formatTaka(business.depositsCollected)}
              />
              <Stat icon={Banknote} label="Withdrawals Paid" value={formatTaka(business.withdrawalsPaid)} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
