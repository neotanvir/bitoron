/**
 * Public surface of the admin content-management store. Screens import from
 * `@/lib/admin/store` only — the reducer/persistence internals stay private.
 *
 * The store is a client-side, localStorage-persisted mock seeded from the
 * shared mock data. `useAdminService()` is the seam a Prisma/API backend
 * replaces; every component talks to that service, never to persistence.
 */
export { default as AdminStoreProvider } from "./AdminStoreProvider";
export type { ToastTone } from "./AdminStoreProvider";
export { useAdminService, type AdminService } from "./service";
export {
  useAdminState,
  useAdminHydrated,
  useAdminToast,
  useProducts,
  useProduct,
  useCategories,
  useBrands,
  useUsers,
  useOrders,
  useOrder,
  useResellers,
  useReseller,
  useCoupons,
  useCoupon,
  useMedia,
  useMediaAsset,
  useHomepage,
  useHomepageSection,
  useSettings,
  useCategoryOptions,
  useBrandOptions,
} from "./hooks";
export { HOMEPAGE_SECTION_META } from "./sections";
export { createId } from "./ids";
// Runtime helpers that live alongside the order types.
export { orderItemTotal, orderSubtotal, orderGrandTotal } from "./types";
export type * from "./types";
