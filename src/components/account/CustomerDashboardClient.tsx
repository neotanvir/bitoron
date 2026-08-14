"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  LayoutDashboard,
  Package,
  User,
  ShieldCheck,
  LogOut,
  ShoppingBag,
  Truck,
  ChevronRight,
  X,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Badge from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDateTime } from "@/lib/admin";
import { useAuth } from "@/components/auth/AuthProvider";
import PersonalInfoForm from "@/components/account/PersonalInfoForm";
import ChangeEmailForm from "@/components/account/ChangeEmailForm";
import ChangePasswordForm from "@/components/account/ChangePasswordForm";
import type { OwnProfileData, CustomerOrderData } from "@/app/actions/account/profileActions";

interface CustomerDashboardClientProps {
  profile: OwnProfileData;
  initialOrders: CustomerOrderData[];
  /** Tab opened on load — sourced from the `/profile?tab=` search param. */
  initialTab?: TabKey;
}

type TabKey = "overview" | "orders" | "profile" | "security";

export default function CustomerDashboardClient({
  profile,
  initialOrders,
  initialTab = "overview",
}: CustomerDashboardClientProps) {
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrderData | null>(null);
  const [orderFilter, setOrderFilter] = useState<string>("ALL");

  const totalOrders = initialOrders.length;
  const activeOrders = initialOrders.filter(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED" && o.status !== "CLOSED"
  );
  const completedOrders = initialOrders.filter((o) => o.status === "DELIVERED");
  const totalSpent = initialOrders
    .filter((o) => o.status !== "CANCELLED")
    .reduce((sum, o) => sum + o.grandTotal, 0);

  const filteredOrders = initialOrders.filter((order) => {
    if (orderFilter === "ACTIVE") {
      return order.status !== "DELIVERED" && order.status !== "CANCELLED" && order.status !== "CLOSED";
    }
    if (orderFilter === "DELIVERED") {
      return order.status === "DELIVERED";
    }
    if (orderFilter === "CANCELLED") {
      return order.status === "CANCELLED";
    }
    return true;
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
      {/* Top Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-gray-100 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-xl font-bold text-primary-700">
            {profile.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-ink-900 sm:text-2xl">{profile.name}</h1>
              <Badge tone="blue">Customer Account</Badge>
            </div>
            <p className="mt-0.5 text-xs text-ink-500 sm:text-sm">
              Phone: <span className="font-medium text-ink-800">{profile.phone}</span>
              {profile.email ? (
                <>
                  {" "}
                  &bull; Email: <span className="font-medium text-ink-800">{profile.email}</span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/products">
            <Button variant="secondary" className="hidden px-4 py-2 text-xs sm:inline-flex">
              <ShoppingBag className="mr-1.5 size-4" aria-hidden="true" />
              Browse Shop
            </Button>
          </Link>
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-gray-200 px-3 py-1.5 text-xs font-semibold text-accent-600 transition-colors hover:bg-accent-50 hover:text-accent-700"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            Logout
          </button>
        </div>
      </div>

      {/* Dashboard Tabs Bar */}
      <div className="flex overflow-x-auto rounded-2xl border border-gray-100 bg-white p-1.5 shadow-sm scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "overview"
              ? "bg-primary-600 text-white shadow-sm"
              : "text-ink-600 hover:bg-gray-50 hover:text-ink-900"
          }`}
        >
          <LayoutDashboard className="size-4" aria-hidden="true" />
          <span>Overview</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("orders")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "orders"
              ? "bg-primary-600 text-white shadow-sm"
              : "text-ink-600 hover:bg-gray-50 hover:text-ink-900"
          }`}
        >
          <Package className="size-4" aria-hidden="true" />
          <span>My Orders</span>
          {totalOrders > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                activeTab === "orders"
                  ? "bg-white/20 text-white"
                  : "bg-gray-100 text-ink-700"
              }`}
            >
              {totalOrders}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "profile"
              ? "bg-primary-600 text-white shadow-sm"
              : "text-ink-600 hover:bg-gray-50 hover:text-ink-900"
          }`}
        >
          <User className="size-4" aria-hidden="true" />
          <span>Profile Settings</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("security")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "security"
              ? "bg-primary-600 text-white shadow-sm"
              : "text-ink-600 hover:bg-gray-50 hover:text-ink-900"
          }`}
        >
          <ShieldCheck className="size-4" aria-hidden="true" />
          <span>Security</span>
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="flex flex-col gap-6">
          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="flex flex-col gap-1 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <span className="text-xs font-medium text-ink-500">Total Orders</span>
              <span className="text-2xl font-bold text-ink-900">{totalOrders}</span>
            </div>
            <div className="flex flex-col gap-1 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <span className="text-xs font-medium text-ink-500">Active Deliveries</span>
              <span className="text-2xl font-bold text-primary-600">{activeOrders.length}</span>
            </div>
            <div className="flex flex-col gap-1 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <span className="text-xs font-medium text-ink-500">Completed</span>
              <span className="text-2xl font-bold text-success-600">{completedOrders.length}</span>
            </div>
            <div className="flex flex-col gap-1 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <span className="text-xs font-medium text-ink-500">Total Spent</span>
              <span className="text-xl font-bold text-ink-900 sm:text-2xl">{formatTaka(totalSpent)}</span>
            </div>
          </div>

          {/* Recent Order Banner */}
          <div className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-ink-900 sm:text-lg">Recent Order</h2>
                <p className="text-xs text-ink-500">Your latest purchase status</p>
              </div>
              {initialOrders.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("orders")}
                  className="flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
                >
                  View All Orders <ChevronRight className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {initialOrders.length === 0 ? (
              <div className="mt-6 flex flex-col items-center justify-center rounded-2xl bg-gray-50 py-10 text-center">
                <ShoppingBag className="size-10 text-ink-300" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-ink-800">No orders placed yet</p>
                <p className="mt-1 text-xs text-ink-500">Explore our catalog and place your first order.</p>
                <Link href="/products" className="mt-4">
                  <Button className="h-9 px-4 text-xs">Start Shopping</Button>
                </Link>
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-gray-100 bg-gray-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200/60 pb-3">
                  <div>
                    <span className="font-mono text-xs font-bold text-ink-900 sm:text-sm">
                      #{initialOrders[0].orderNumber}
                    </span>
                    <span className="ml-2 text-xs text-ink-500">
                      {formatDateTime(new Date(initialOrders[0].placedAt), true)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="blue">{initialOrders[0].status}</Badge>
                    <span className="text-sm font-bold text-ink-900">
                      {formatTaka(initialOrders[0].grandTotal)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    {initialOrders[0].items[0]?.imageUrl ? (
                      <div className="relative size-12 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-white">
                        <Image
                          src={initialOrders[0].items[0].imageUrl}
                          alt={initialOrders[0].items[0].productName}
                          fill
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-gray-200 text-ink-500">
                        <Package className="size-6" />
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-semibold text-ink-900 sm:text-sm">
                        {initialOrders[0].items[0]?.productName || "Product"}
                        {initialOrders[0].items.length > 1
                          ? ` + ${initialOrders[0].items.length - 1} more item(s)`
                          : ""}
                      </p>
                      <p className="text-xs text-ink-500">
                        {initialOrders[0].items.reduce((sum, i) => sum + i.quantity, 0)} Total Quantity
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    className="h-9 px-4 text-xs"
                    onClick={() => setSelectedOrder(initialOrders[0])}
                  >
                    View Order Details
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MY ORDERS */}
      {activeTab === "orders" && (
        <div className="flex flex-col gap-5 rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-ink-900 sm:text-lg">My Orders</h2>
              <p className="text-xs text-ink-500">Track and view your past orders</p>
            </div>

            {/* Filter Buttons */}
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-gray-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => setOrderFilter("ALL")}
                className={`rounded-lg px-3 py-1.5 font-bold transition-colors ${
                  orderFilter === "ALL" ? "bg-white text-ink-900 shadow-sm" : "text-ink-600 hover:text-ink-900"
                }`}
              >
                All ({initialOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter("ACTIVE")}
                className={`rounded-lg px-3 py-1.5 font-bold transition-colors ${
                  orderFilter === "ACTIVE" ? "bg-white text-ink-900 shadow-sm" : "text-ink-600 hover:text-ink-900"
                }`}
              >
                Active ({activeOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter("DELIVERED")}
                className={`rounded-lg px-3 py-1.5 font-bold transition-colors ${
                  orderFilter === "DELIVERED" ? "bg-white text-ink-900 shadow-sm" : "text-ink-600 hover:text-ink-900"
                }`}
              >
                Delivered ({completedOrders.length})
              </button>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl bg-gray-50 py-12 text-center">
              <Package className="size-10 text-ink-300" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-ink-800">No orders found</p>
              <p className="mt-1 text-xs text-ink-500">No orders match the selected filter criteria.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {filteredOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition-all hover:border-gray-200"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                    <div>
                      <span className="font-mono text-sm font-bold text-ink-900">
                        #{order.orderNumber}
                      </span>
                      <span className="ml-2 text-xs text-ink-500">
                        Placed on {formatDateTime(new Date(order.placedAt), true)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={order.status === "DELIVERED" ? "green" : order.status === "CANCELLED" ? "red" : "amber"}>
                        {order.status}
                      </Badge>
                      <span className="text-sm font-bold text-ink-900">{formatTaka(order.grandTotal)}</span>
                    </div>
                  </div>

                  {/* Order Items Summary List */}
                  <div className="flex flex-col gap-3">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between text-xs sm:text-sm">
                        <div className="flex items-center gap-3">
                          {item.imageUrl ? (
                            <div className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
                              <Image src={item.imageUrl} alt={item.productName} fill className="object-cover" />
                            </div>
                          ) : (
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-ink-400">
                              <Package className="size-5" />
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-ink-900">{item.productName}</p>
                            <p className="text-xs text-ink-500">
                              {item.quantity} x {formatTaka(item.unitPrice)}
                            </p>
                          </div>
                        </div>
                        <span className="font-bold text-ink-900">{formatTaka(item.lineTotal)}</span>
                      </div>
                    ))}
                  </div>

                  {/* Courier Tracking Status Bar if available */}
                  {order.courierName && (
                    <div className="flex items-center gap-2 rounded-xl bg-gray-50 p-2.5 text-xs text-ink-700">
                      <Truck className="size-4 text-primary-600" aria-hidden="true" />
                      <span>
                        Shipped via <strong>{order.courierName}</strong>
                        {order.trackingNumber ? ` (Tracking #: ${order.trackingNumber})` : ""}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <Button variant="secondary" className="h-8 px-3 text-xs" onClick={() => setSelectedOrder(order)}>
                      View Full Details
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PROFILE SETTINGS */}
      {activeTab === "profile" && (
        <div className="flex flex-col gap-6">
          <PersonalInfoForm initialProfile={profile} />
        </div>
      )}

      {/* TAB 4: SECURITY */}
      {activeTab === "security" && (
        <div className="flex flex-col gap-6">
          <ChangeEmailForm currentEmail={profile.email} />
          <ChangePasswordForm />
        </div>
      )}

      {/* ORDER DETAILS MODAL */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-ink-900">Order #{selectedOrder.orderNumber}</h3>
                <p className="text-xs text-ink-500">
                  {formatDateTime(new Date(selectedOrder.placedAt), true)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="flex size-8 items-center justify-center rounded-full text-ink-400 hover:bg-gray-100 hover:text-ink-900"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            {/* Status Header */}
            <div className="flex items-center justify-between rounded-2xl bg-gray-50 p-3 text-xs">
              <span className="font-medium text-ink-500">Order Status:</span>
              <Badge tone="blue">{selectedOrder.status}</Badge>
            </div>

            {/* Items Breakdown */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-ink-400">Order Items</h4>
              <div className="mt-2 flex flex-col divide-y divide-gray-100">
                {selectedOrder.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <p className="font-semibold text-ink-900">{item.productName}</p>
                      <p className="text-xs text-ink-500">
                        {item.quantity} x {formatTaka(item.unitPrice)}
                      </p>
                    </div>
                    <span className="font-bold text-ink-900">{formatTaka(item.lineTotal)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals Summary */}
            <div className="flex flex-col gap-1.5 border-t border-gray-100 pt-3 text-xs">
              <div className="flex justify-between text-ink-600">
                <span>Subtotal</span>
                <span>{formatTaka(selectedOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between text-ink-600">
                <span>Delivery Charge</span>
                <span>{formatTaka(selectedOrder.shippingTotal)}</span>
              </div>
              {selectedOrder.discountTotal > 0 && (
                <div className="flex justify-between text-success-600">
                  <span>Discount</span>
                  <span>-{formatTaka(selectedOrder.discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-ink-900 border-t border-gray-100 pt-2 mt-1">
                <span>Grand Total</span>
                <span>{formatTaka(selectedOrder.grandTotal)}</span>
              </div>
            </div>

            {/* Shipping Address */}
            {selectedOrder.shippingAddress && (
              <div className="border-t border-gray-100 pt-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-ink-400">Shipping Address</h4>
                <div className="mt-1 text-xs text-ink-700">
                  <p className="font-semibold">{selectedOrder.shippingAddress.fullName}</p>
                  <p>{selectedOrder.shippingAddress.phone}</p>
                  <p>{selectedOrder.shippingAddress.line1}</p>
                  {selectedOrder.shippingAddress.line2 && <p>{selectedOrder.shippingAddress.line2}</p>}
                  <p>
                    {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.district}{" "}
                    {selectedOrder.shippingAddress.postcode}
                  </p>
                </div>
              </div>
            )}

            {/* Courier Tracking Info */}
            {selectedOrder.courierName && (
              <div className="border-t border-gray-100 pt-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-ink-400">Courier Tracking</h4>
                <div className="mt-1 rounded-xl bg-primary-50/60 p-3 text-xs text-primary-900">
                  <p>
                    Partner: <strong>{selectedOrder.courierName}</strong>
                  </p>
                  {selectedOrder.trackingNumber && (
                    <p>
                      Tracking #: <strong>{selectedOrder.trackingNumber}</strong>
                    </p>
                  )}
                  {selectedOrder.courierStatus && (
                    <p>
                      Status: <strong>{selectedOrder.courierStatus}</strong>
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="pt-2">
              <Button variant="secondary" className="w-full" onClick={() => setSelectedOrder(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
