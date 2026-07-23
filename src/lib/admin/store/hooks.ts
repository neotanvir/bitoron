"use client";

import { useContext } from "react";
import { AdminStoreContext } from "./AdminStoreProvider";
import type {
  AdminBrand,
  AdminCategory,
  AdminOrder,
  AdminProduct,
  AdminState,
  AdminUser,
  HomepageConfig,
  HomepageSection,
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

export function useOrders(): AdminOrder[] {
  return useStoreContext().state.orders;
}

export function useOrder(id: string): AdminOrder | null {
  return useStoreContext().state.orders.find((order) => order.id === id) ?? null;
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
