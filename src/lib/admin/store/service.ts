"use client";

import { useContext, useMemo } from "react";
import type { OrderStatus, ProductStatus } from "@/lib/database";
import { AdminStoreContext } from "./AdminStoreProvider";
import { useOrderStore } from "@/components/orders/OrderStoreProvider";
import { createId } from "./ids";
import { seedState } from "./seed";
import { clearState } from "./persistence";
import {
  createBrandAction,
  createCategoryAction,
  createProductAction,
  updateCategoryAction,
} from "@/app/actions/admin/catalogActions";
import { updateOrderStatusAction } from "@/app/actions/admin/orderActions";
import { approveCommissionAction, rejectWithdrawalAction } from "@/app/actions/admin/financeActions";
import type {
  AdminBrand,
  AdminCategory,
  AdminCoupon,
  AdminOrder,
  AdminOrderStatus,
  AdminProduct,
  AdminReseller,
  AdminUser,
  CommissionRule,
  WithdrawalRequest,
  BrandInput,
  CategoryInput,
  CouponInput,
  HomepageSection,
  HomepageSectionContent,
  MediaAsset,
  MediaInput,
  OrderInput,
  ProductInput,
  ResellerInput,
  ResellerStatus,
  StoreSettings,
  UserInput,
  UserStatus,
} from "./types";

/**
 * The typed action API every admin screen calls. This is the single seam
 * between the UI and the data layer: today each method dispatches to the local
 * reducer and shows a toast; a production build swaps the bodies for Prisma /
 * API calls (e.g. `await fetch(...)`) without changing any caller.
 */
export interface AdminService {
  products: {
    create: (input: ProductInput) => AdminProduct;
    update: (id: string, input: ProductInput) => void;
    remove: (ids: string[]) => void;
    setStatus: (ids: string[], status: ProductStatus) => void;
  };
  categories: {
    create: (input: CategoryInput) => AdminCategory;
    update: (id: string, input: CategoryInput) => void;
    remove: (id: string) => void;
    reorder: (orderedIds: string[]) => void;
  };
  brands: {
    create: (input: BrandInput) => AdminBrand;
    update: (id: string, input: BrandInput) => void;
    remove: (id: string) => void;
  };
  users: {
    create: (input: UserInput) => AdminUser;
    update: (id: string, input: UserInput) => void;
    remove: (id: string) => void;
    setStatus: (id: string, status: UserStatus) => void;
  };
  orders: {
    create: (input: OrderInput) => AdminOrder;
    update: (id: string, input: OrderInput) => void;
    remove: (id: string) => void;
    setStatus: (id: string, status: AdminOrderStatus) => void;
  };
  resellers: {
    create: (input: ResellerInput) => AdminReseller;
    update: (id: string, input: ResellerInput) => void;
    remove: (id: string) => void;
    setStatus: (id: string, status: ResellerStatus) => void;
  };
  coupons: {
    create: (input: CouponInput) => AdminCoupon;
    update: (id: string, input: CouponInput) => void;
    remove: (id: string) => void;
    toggle: (id: string, active: boolean) => void;
  };
  media: {
    create: (input: MediaInput) => MediaAsset;
    update: (id: string, changes: Partial<MediaAsset>) => void;
    remove: (ids: string[]) => void;
  };
  homepage: {
    /** Commits section meta (title/subtitle/enabled/schedule) and content together. */
    save: (
      id: string,
      changes: Partial<Omit<HomepageSection, "id" | "content">>,
      content: HomepageSectionContent,
    ) => void;
    updateSection: (
      id: string,
      changes: Partial<Omit<HomepageSection, "id" | "content">>,
    ) => void;
    updateContent: (id: string, content: HomepageSectionContent) => void;
    toggle: (id: string) => void;
    move: (id: string, direction: "up" | "down") => void;
  };
  commissionRules: {
    create: (input: Omit<CommissionRule, "id" | "createdAt">) => CommissionRule;
    update: (id: string, input: Partial<CommissionRule>) => void;
    remove: (id: string) => void;
  };
  withdrawals: {
    request: (
      resellerId: string,
      resellerName: string,
      amount: number,
      paymentMethod: "BKASH" | "NAGAD" | "BANK",
      accountDetails: string,
    ) => WithdrawalRequest;
    approve: (id: string, notes?: string) => void;
    reject: (id: string, notes?: string) => void;
  };
  settings: {
    update: (changes: Partial<StoreSettings>) => void;
  };
  reset: () => void;
}

export function useAdminService(): AdminService {
  const context = useContext(AdminStoreContext);
  if (!context) {
    throw new Error("useAdminService must be used within <AdminStoreProvider>.");
  }
  const { dispatch, notify } = context;
  const orderStore = useOrderStore();

  return useMemo<AdminService>(() => {
    const now = () => new Date().toISOString();

    return {
      products: {
        create(input) {
          const timestamp = now();
          const product: AdminProduct = {
            ...input,
            id: createId("prod"),
            ratingAverage: 0,
            ratingCount: 0,
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          dispatch({ type: "PRODUCT_CREATE", product });
          // Call Server Action asynchronously to persist to PostgreSQL
          createProductAction({
            name: input.name,
            slug: input.slug,
            categoryId: input.categoryId,
            brandId: input.brandId,
            description: input.description,
            price: input.price,
            cost: input.cost,
            compareAtPrice: input.compareAtPrice,
          }).catch((err) => console.error("[ServerAction] product create error:", err));

          notify(`Product “${product.name}” created`);
          return product;
        },
        update(id, input) {
          dispatch({ type: "PRODUCT_UPDATE", id, changes: { ...input }, updatedAt: now() });
          notify("Product saved");
        },
        remove(ids) {
          dispatch({ type: "PRODUCT_DELETE", ids });
          notify(ids.length > 1 ? `${ids.length} products deleted` : "Product deleted");
        },
        setStatus(ids, status) {
          dispatch({ type: "PRODUCT_SET_STATUS", ids, status, updatedAt: now() });
          notify(ids.length > 1 ? `${ids.length} products updated` : "Status updated");
        },
      },

      categories: {
        create(input) {
          const category: AdminCategory = { ...input, id: createId("cat"), position: 0 };
          dispatch({ type: "CATEGORY_CREATE", category });
          createCategoryAction({
            name: input.name,
            slug: input.slug,
            parentId: input.parentId,
            description: input.description,
            imageUrl: input.imageUrl,
          }).catch((err) => console.error("[ServerAction] category create error:", err));

          notify(`Category “${category.name}” created`);
          return category;
        },
        update(id, input) {
          dispatch({ type: "CATEGORY_UPDATE", id, changes: input });
          updateCategoryAction(id, input).catch((err) => console.error("[ServerAction] category update error:", err));
          notify("Category saved");
        },
        remove(id) {
          dispatch({ type: "CATEGORY_DELETE", id });
          notify("Category deleted");
        },
        reorder(orderedIds) {
          dispatch({ type: "CATEGORY_REORDER", orderedIds });
        },
      },

      brands: {
        create(input) {
          const brand: AdminBrand = { ...input, id: createId("brand") };
          dispatch({ type: "BRAND_CREATE", brand });
          createBrandAction({
            name: input.name,
            slug: input.slug,
            logoUrl: input.logoUrl,
            description: input.description,
          }).catch((err) => console.error("[ServerAction] brand create error:", err));

          notify(`Brand “${brand.name}” created`);
          return brand;
        },
        update(id, input) {
          dispatch({ type: "BRAND_UPDATE", id, changes: input });
          notify("Brand saved");
        },
        remove(id) {
          dispatch({ type: "BRAND_DELETE", id });
          notify("Brand deleted");
        },
      },

      users: {
        create(input) {
          const user: AdminUser = {
            ...input,
            id: createId("usr"),
            avatarUrl: null,
            createdAt: now(),
          };
          dispatch({ type: "USER_CREATE", user });
          notify(`User “${user.name}” created`);
          return user;
        },
        update(id, input) {
          dispatch({ type: "USER_UPDATE", id, changes: input });
          notify("User saved");
        },
        remove(id) {
          dispatch({ type: "USER_DELETE", id });
          notify("User deleted");
        },
        setStatus(id, status) {
          dispatch({ type: "USER_SET_STATUS", id, status });
          notify("Status updated");
        },
      },

      orders: {
        create(input) {
          const timestamp = now();
          const date = timestamp.slice(0, 10).replace(/-/g, "");
          const suffix = Math.floor(1000 + Math.random() * 9000);
          const order: AdminOrder = {
            ...input,
            id: createId("ord"),
            orderNumber: `BIT-${date}-${suffix}`,
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          dispatch({ type: "ORDER_CREATE", order });
          notify(`Order ${order.orderNumber} created`);
          return order;
        },
        update(id, input) {
          dispatch({ type: "ORDER_UPDATE", id, changes: { ...input }, updatedAt: now() });
          notify("Order saved");
        },
        remove(id) {
          // Real (checkout-placed) orders live in the shared store; seeded demo
          // orders live in the admin reducer. Remove from whichever owns it.
          if (orderStore.getById(id)) {
            orderStore.remove(id);
          } else {
            dispatch({ type: "ORDER_DELETE", id });
          }
          notify("Order deleted");
        },
        setStatus(id, status) {
          if (orderStore.getById(id)) {
            orderStore.updateStatus(id, status);
          } else {
            dispatch({ type: "ORDER_SET_STATUS", id, status, updatedAt: now() });
          }
          updateOrderStatusAction({ orderId: id, newStatus: status as OrderStatus }).catch((err) =>
            console.error("[ServerAction] order setStatus error:", err)
          );
          notify("Order status updated");
        },
      },

      resellers: {
        create(input) {
          const timestamp = now();
          const reseller: AdminReseller = {
            ...input,
            id: createId("res"),
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          dispatch({ type: "RESELLER_CREATE", reseller });
          notify(`Reseller “${reseller.fullName}” created`);
          return reseller;
        },
        update(id, input) {
          dispatch({ type: "RESELLER_UPDATE", id, changes: { ...input }, updatedAt: now() });
          notify("Reseller saved");
        },
        remove(id) {
          dispatch({ type: "RESELLER_DELETE", id });
          notify("Reseller deleted");
        },
        setStatus(id, status) {
          dispatch({ type: "RESELLER_SET_STATUS", id, status, updatedAt: now() });
          notify("Reseller status updated");
        },
      },

      coupons: {
        create(input) {
          const timestamp = now();
          const coupon: AdminCoupon = {
            ...input,
            id: createId("cpn"),
            usedCount: 0,
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          dispatch({ type: "COUPON_CREATE", coupon });
          notify(`Coupon ${coupon.code} created`);
          return coupon;
        },
        update(id, input) {
          dispatch({ type: "COUPON_UPDATE", id, changes: { ...input }, updatedAt: now() });
          notify("Coupon saved");
        },
        remove(id) {
          dispatch({ type: "COUPON_DELETE", id });
          notify("Coupon deleted");
        },
        toggle(id, active) {
          dispatch({ type: "COUPON_TOGGLE", id, active, updatedAt: now() });
          notify(active ? "Coupon activated" : "Coupon deactivated");
        },
      },

      media: {
        create(input) {
          const asset: MediaAsset = {
            ...input,
            id: createId("med"),
            createdAt: now(),
          };
          dispatch({ type: "MEDIA_CREATE", asset });
          notify(`"${asset.name}" added`);
          return asset;
        },
        update(id, changes) {
          dispatch({ type: "MEDIA_UPDATE", id, changes });
          notify("Asset updated");
        },
        remove(ids) {
          dispatch({ type: "MEDIA_DELETE", ids });
          notify(ids.length > 1 ? `${ids.length} assets deleted` : "Asset deleted");
        },
      },

      homepage: {
        save(id, changes, content) {
          dispatch({ type: "HOMEPAGE_UPDATE_SECTION", id, changes });
          dispatch({ type: "HOMEPAGE_UPDATE_CONTENT", id, content });
          notify("Section saved");
        },
        updateSection(id, changes) {
          dispatch({ type: "HOMEPAGE_UPDATE_SECTION", id, changes });
          notify("Section saved");
        },
        updateContent(id, content) {
          dispatch({ type: "HOMEPAGE_UPDATE_CONTENT", id, content });
          notify("Section content saved");
        },
        toggle(id) {
          dispatch({ type: "HOMEPAGE_TOGGLE_SECTION", id });
        },
        move(id, direction) {
          dispatch({ type: "HOMEPAGE_MOVE_SECTION", id, direction });
        },
      },

      settings: {
        update(changes) {
          dispatch({ type: "SETTINGS_UPDATE", changes });
          notify("Settings saved");
        },
      },

      commissionRules: {
        create(input) {
          const rule: CommissionRule = {
            ...input,
            id: createId("rule"),
            createdAt: now(),
          };
          dispatch({ type: "COMMISSION_RULE_CREATE", rule });
          notify(`Commission rule "${rule.name}" created`);
          return rule;
        },
        update(id, changes) {
          dispatch({ type: "COMMISSION_RULE_UPDATE", id, changes });
          notify("Commission rule updated");
        },
        remove(id) {
          dispatch({ type: "COMMISSION_RULE_DELETE", id });
          notify("Commission rule deleted");
        },
      },

      withdrawals: {
        request(resellerId, resellerName, amount, paymentMethod, accountDetails) {
          const timestamp = now();
          const request: WithdrawalRequest = {
            id: createId("wd"),
            resellerId,
            resellerName,
            amount,
            paymentMethod,
            accountDetails,
            status: "PENDING",
            notes: "Submitted via reseller portal",
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          dispatch({ type: "WITHDRAWAL_CREATE", request });
          dispatch({
            type: "WALLET_TRANSACTION_CREATE",
            transaction: {
              id: createId("tx"),
              resellerId,
              type: "WITHDRAWAL_REQUEST",
              amount,
              balanceAfter: 0,
              description: `Withdrawal request submitted (${paymentMethod})`,
              referenceId: request.id,
              createdAt: timestamp,
            },
          });
          notify(`Withdrawal request for ৳${amount.toLocaleString()} submitted`);
          return request;
        },
        approve(id, notes) {
          const timestamp = now();
          dispatch({
            type: "WITHDRAWAL_UPDATE",
            id,
            changes: { status: "PAID", notes: notes ?? "Payout approved by admin" },
            updatedAt: timestamp,
          });
          approveCommissionAction({ commissionId: id }).catch((err) =>
            console.error("[ServerAction] approve commission error:", err)
          );
          notify("Withdrawal approved and marked as PAID");
        },
        reject(id, notes) {
          const timestamp = now();
          dispatch({
            type: "WITHDRAWAL_UPDATE",
            id,
            changes: { status: "REJECTED", notes: notes ?? "Payout request rejected by admin" },
            updatedAt: timestamp,
          });
          rejectWithdrawalAction({ withdrawalId: id, reason: notes }).catch((err) =>
            console.error("[ServerAction] reject withdrawal error:", err)
          );
          notify("Withdrawal request rejected");
        },
      },

      reset() {
        clearState();
        dispatch({ type: "RESET", state: seedState() });
        notify("Reset to demo data", "info");
      },
    };
  }, [dispatch, notify, orderStore]);
}
