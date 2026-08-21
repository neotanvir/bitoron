"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { humanizeOrderStatus } from "@/lib/admin/orderLifecycle";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import OrderFormModal from "@/components/admin/orders/OrderFormModal";
import OrderEditModal from "@/components/admin/orders/OrderEditModal";
import OrderDetailModal from "@/components/admin/orders/OrderDetailModal";
import { useAdminRole } from "@/components/admin/useAdminRole";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import { canCreateOrders, canDeleteOrder, canEditOrders } from "@/lib/admin/rbac";
import { orderGrandTotal } from "@/lib/admin/store";
import type { AdminOrder } from "@/lib/admin/store";
import { getAdminOrdersAction, updateOrderStatusAction } from "@/app/actions/admin/orderActions";
import { useToast } from "@/components/ui/ToastProvider";

import { BANGLADESH_DISTRICTS } from "@/data/bangladeshLocations";

const PAGE_SIZE = 8;

const SOURCE_FILTERS = ["WEBSITE", "RESELLER"];
// Matches the real Prisma OrderStatus enum exactly (see schema.prisma) — not
// the drifted AdminOrderStatus mock type, which includes CONFIRMED/PACKED
// values no real order can ever have.
const STATUS_FILTERS = [
  "PENDING",
  "HOLD_APPLIED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
  "REFUNDED",
  "CLOSED",
];

const selectClass =
  "h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

export default function OrdersManager({
  initialOrders,
}: {
  initialOrders?: AdminOrder[];
} = {}) {
  const [orders, setOrders] = useState<AdminOrder[]>(initialOrders ?? []);
  const role = useAdminRole();
  const searchParams = useSearchParams();
  const { success, error: toastError } = useToast();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<AdminOrder | null>(null);
  const [viewing, setViewing] = useState<AdminOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AdminOrder | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const availableCities = useMemo(() => {
    if (!districtFilter) return [];
    const match = BANGLADESH_DISTRICTS.find(
      (d) => d.name.toLowerCase() === districtFilter.toLowerCase(),
    );
    return match ? match.upazilas : [];
  }, [districtFilter]);

  async function refreshOrders() {
    const fresh = await getAdminOrdersAction({
      status: statusFilter || undefined,
      district: districtFilter || undefined,
      city: cityFilter || undefined,
    });
    setOrders(fresh);
    // Keep the currently open detail/edit view in sync with the refetch.
    setViewing((prev) => (prev ? fresh.find((o) => o.id === prev.id) ?? null : prev));
  }

  // Deep-link support: /admin/orders?orderId=... opens that order's detail
  // view directly (used by the dashboard's Recent Orders widget).
  useEffect(() => {
    const orderId = searchParams.get("orderId");
    if (!orderId) return;
    const match = orders.find((order) => order.id === orderId);
    if (match) setViewing(match);
  }, [searchParams, orders]);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const dQuery = districtFilter.trim().toLowerCase();
    const cQuery = cityFilter.trim().toLowerCase();

    return [...orders]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((order) => {
        if (statusFilter && order.status !== statusFilter) return false;
        if (sourceFilter && order.source !== sourceFilter) return false;
        if (dQuery && !order.address.toLowerCase().includes(dQuery)) return false;
        if (cQuery && !order.address.toLowerCase().includes(cQuery)) return false;
        if (query) {
          const haystack = `${order.orderNumber} ${order.customerName} ${order.phone} ${order.address}`.toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      });
  }, [orders, search, statusFilter, sourceFilter, districtFilter, cityFilter]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  async function confirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await updateOrderStatusAction({ orderId: cancelTarget.id, newStatus: "CANCELLED" });
      success(`Order ${cancelTarget.orderNumber} cancelled`);
      await refreshOrders();
    } catch (err) {
      toastError(err instanceof Error ? err.message : "Failed to cancel order.");
    } finally {
      setCancelling(false);
      setCancelTarget(null);
    }
  }

  const columns: Column<AdminOrder>[] = [
    {
      header: "Order",
      cell: (order) => (
        <div>
          <button
            type="button"
            onClick={() => setViewing(order)}
            className="text-left font-medium text-primary-600 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {order.orderNumber}
          </button>
          <p className="text-xs text-ink-400">
            {order.source === "RESELLER" ? "Reseller Order" : "Website Order"}
          </p>
        </div>
      ),
    },
    {
      header: "Customer",
      hideOnMobile: true,
      cell: (order) => (
        <div>
          <p className="text-ink-800">{order.customerName}</p>
          <p className="text-xs text-ink-400">{order.phone || "—"}</p>
        </div>
      ),
    },
    {
      header: "Reseller",
      cell: (order) =>
        order.source === "RESELLER" ? (
          <div>
            <p className="text-ink-800">{order.resellerName ?? "—"}</p>
            <p className="text-xs text-ink-400">Code: {order.resellerCode ?? "—"}</p>
          </div>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    { header: "Date", hideOnMobile: true, cell: (order) => formatDate(new Date(order.createdAt)) },
    { header: "Total", align: "right", cell: (order) => formatTaka(orderGrandTotal(order)) },
    {
      header: "Payment",
      hideOnMobile: true,
      cell: (order) => <Badge tone={statusTone(order.paymentStatus)}>{humanizeStatus(order.paymentStatus)}</Badge>,
    },
    {
      header: "Status",
      cell: (order) => <Badge tone={statusTone(order.status)}>{humanizeOrderStatus(order.status)}</Badge>,
    },
    {
      header: "",
      align: "right",
      cell: (order) => (
        <ActionMenu
          items={[
            { label: "View", onSelect: () => setViewing(order) },
            { label: "Edit", onSelect: () => setEditing(order), disabled: !canEditOrders(role) },
            {
              label: "Cancel order",
              danger: true,
              onSelect: () => setCancelTarget(order),
              disabled: !canDeleteOrder(role, order.status) || order.status === "CANCELLED",
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search orders…"
          aria-label="Search orders"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-64"
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            className={selectClass}
          >
            <option value="">All statuses</option>
            {STATUS_FILTERS.map((status) => (
              <option key={status} value={status}>
                {humanizeOrderStatus(status)}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(event) => {
              setSourceFilter(event.target.value);
              setPage(1);
            }}
            className={selectClass}
          >
            <option value="">All sources</option>
            {SOURCE_FILTERS.map((source) => (
              <option key={source} value={source}>
                {humanizeStatus(source)}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by district"
            value={districtFilter}
            onChange={(event) => {
              const val = event.target.value;
              setDistrictFilter(val);
              setCityFilter("");
              setPage(1);
            }}
            className={selectClass}
          >
            <option value="">All districts</option>
            {BANGLADESH_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by city or upazila"
            value={cityFilter}
            disabled={!districtFilter}
            onChange={(event) => {
              setCityFilter(event.target.value);
              setPage(1);
            }}
            className={`${selectClass} disabled:bg-gray-50 disabled:text-ink-400`}
          >
            <option value="">{districtFilter ? "All cities / upazilas" : "Select district first"}</option>
            {availableCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          {canCreateOrders(role) && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex h-10 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
            >
              <Plus className="size-4" aria-hidden="true" />
              Create Order
            </button>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={pageRows}
        getRowId={(order) => order.id}
        onRowClick={(order) => setViewing(order)}
        emptyTitle="No orders found"
        emptyDescription="Create an order or adjust your filters."
      />

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink-500">
          {rows.length === 0
            ? "No orders"
            : `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(
                rows.length,
                currentPage * PAGE_SIZE,
              )} of ${rows.length}`}
        </p>
        {totalPages > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              aria-label="Previous page"
              className="flex size-9 items-center justify-center rounded-lg border border-gray-200 text-ink-600 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-ink-300"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <span className="text-sm font-medium text-ink-700">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              aria-label="Next page"
              className="flex size-9 items-center justify-center rounded-lg border border-gray-200 text-ink-600 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-ink-300"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {createOpen && <OrderFormModal onClose={() => setCreateOpen(false)} onCreated={refreshOrders} />}

      {editing && (
        <OrderEditModal
          key={`edit-${editing.id}`}
          order={editing}
          onClose={() => setEditing(null)}
          onSaved={refreshOrders}
        />
      )}

      {viewing && (
        <OrderDetailModal
          key={`detail-${viewing.id}`}
          order={viewing}
          onClose={() => setViewing(null)}
          onSaved={refreshOrders}
          onEdit={() => {
            const target = viewing;
            setViewing(null);
            setEditing(target);
          }}
        />
      )}

      <ConfirmDialog
        open={cancelTarget !== null}
        title={cancelTarget ? `Cancel ${cancelTarget.orderNumber}?` : ""}
        description="This marks the order as Cancelled. Orders are permanent financial records and are never deleted."
        confirmLabel={cancelling ? "Cancelling…" : "Cancel order"}
        danger
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
