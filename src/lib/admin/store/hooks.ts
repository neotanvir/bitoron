"use client";

import { useContext, useMemo } from "react";
import { AdminStoreContext } from "./AdminStoreProvider";
import { useOrderStore } from "@/components/orders/OrderStoreProvider";
import type {
  AdminBrand,
  AdminCategory,
  AdminCoupon,
  AdminOrder,
  AdminProduct,
  AdminReseller,
  AdminState,
  AdminUser,
  CommissionRule,
  WalletTransaction,
  WithdrawalRequest,
  HomepageConfig,
  HomepageSection,
  MediaAsset,
  StoreSettings,
} from "./types";

function useStoreContext() {
  const context = useContext(AdminStoreContext);
  if (!context) {
    throw new Error("Admin store hooks must be used within <AdminStoreProvider>.");
  }
  return context;
}

export function useAdminState(): AdminState {
  return useStoreContext().state;
}

export function useAdminHydrated(): boolean {
  return useStoreContext().hydrated;
}

export function useAdminToast() {
  return useStoreContext().notify;
}

export function useProducts(): AdminProduct[] {
  return useStoreContext().state.products;
}

export function useProduct(id: string): AdminProduct | null {
  return useStoreContext().state.products.find((product) => product.id === id) ?? null;
}

export function useCategories(): AdminCategory[] {
  return useStoreContext().state.categories;
}

export function useBrands(): AdminBrand[] {
  return useStoreContext().state.brands;
}

export function useUsers(): AdminUser[] {
  return useStoreContext().state.users;
}

/**
 * Orders visible to the admin = real orders from the shared order store
 * (written by checkout) MERGED with the admin store's seeded demo orders,
 * de-duplicated by id. Real orders take precedence. This gives the dashboard
 * live data the moment a customer checks out, while keeping the demo dataset
 * populated until a real backend replaces it.
 *
 * Admin mutations (status updates, deletes) on real orders route through the
 * shared store via `useAdminService().orders`; seeded orders continue to use
 * the admin store reducer. See `service.ts`.
 */
export function useOrders(): AdminOrder[] {
  const seeded = useStoreContext().state.orders;
  const { orders: live } = useOrderStore();
  return useMemo(() => {
    const liveIds = new Set(live.map((order) => order.id));
    return [...live, ...seeded.filter((order) => !liveIds.has(order.id))];
  }, [live, seeded]);
}

export function useOrder(id: string): AdminOrder | null {
  const orders = useOrders();
  return orders.find((order) => order.id === id) ?? null;
}

export function useResellers(): AdminReseller[] {
  const stateResellers = useStoreContext().state.resellers;
  return useMemo(() => {
    const resellers = stateResellers ?? [];
    return resellers.map((r) => ({
      ...r,
      fullName: r?.fullName ?? "Unnamed Reseller",
      email: r?.email ?? "",
      phone: r?.phone ?? "",
      status: r?.status ?? "PENDING",
      referralCode: r?.referralCode ?? "",
      commissionType: r?.commissionType ?? "PERCENTAGE",
      commissionValue: r?.commissionValue ?? 0,
      walletBalance: r?.walletBalance ?? 0,
      totalSales: r?.totalSales ?? 0,
      totalEarnings: r?.totalEarnings ?? 0,
      totalWithdrawn: r?.totalWithdrawn ?? 0,
      createdAt: r?.createdAt ?? new Date().toISOString(),
      updatedAt: r?.updatedAt ?? new Date().toISOString(),
    }));
  }, [stateResellers]);
}

export function useReseller(id: string): AdminReseller | null {
  const resellers = useResellers();
  return resellers.find((reseller) => reseller.id === id) ?? null;
}

export function useCoupons(): AdminCoupon[] {
  return useStoreContext().state.coupons ?? [];
}

export function useCoupon(id: string): AdminCoupon | null {
  return (useStoreContext().state.coupons ?? []).find((coupon) => coupon.id === id) ?? null;
}

export function useMedia(): MediaAsset[] {
  return useStoreContext().state.media ?? [];
}

export function useMediaAsset(id: string): MediaAsset | null {
  return (useStoreContext().state.media ?? []).find((asset) => asset.id === id) ?? null;
}

export function useHomepage(): HomepageConfig {
  return useStoreContext().state.homepage;
}

export function useHomepageSection(id: string): HomepageSection | null {
  return useStoreContext().state.homepage.sections.find((section) => section.id === id) ?? null;
}

export function useSettings(): StoreSettings {
  return useStoreContext().state.settings;
}

export function useCommissionRules(): CommissionRule[] {
  return useStoreContext().state.commissionRules ?? [];
}

export function useWalletTransactions(): WalletTransaction[] {
  return useStoreContext().state.walletTransactions ?? [];
}

export function useWithdrawals(): WithdrawalRequest[] {
  return useStoreContext().state.withdrawals ?? [];
}

/** `{ id, name }` option lists for select inputs, sorted by name. */
export function useCategoryOptions(): { id: string; name: string }[] {
  return [...useStoreContext().state.categories]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((category) => ({ id: category.id, name: category.name }));
}

export function useBrandOptions(): { id: string; name: string }[] {
  return [...useStoreContext().state.brands]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((brand) => ({ id: brand.id, name: brand.name }));
}
