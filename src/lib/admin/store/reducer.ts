import type { ProductStatus } from "@/lib/database";
import type {
  AdminBrand,
  AdminCategory,
  AdminCoupon,
  AdminOrder,
  AdminOrderStatus,
  AdminProduct,
  AdminReseller,
  AdminState,
  AdminUser,
  HomepageSection,
  HomepageSectionContent,
  CommissionRule,
  WalletTransaction,
  WithdrawalRequest,
  MediaAsset,
  ResellerStatus,
  StoreSettings,
  UserStatus,
} from "./types";

/**
 * All the ways the admin state can change. Kept as a single serializable action
 * union so the reducer stays pure and the provider can persist after each
 * dispatch. A Prisma-backed service would translate the same intents into API
 * calls; this reducer is only the local mock implementation of those intents.
 */
export type AdminAction =
  | { type: "HYDRATE"; state: AdminState }
  | { type: "RESET"; state: AdminState }
  | { type: "PRODUCT_CREATE"; product: AdminProduct }
  | { type: "PRODUCT_UPDATE"; id: string; changes: Partial<AdminProduct>; updatedAt: string }
  | { type: "PRODUCT_DELETE"; ids: string[] }
  | { type: "PRODUCT_SET_STATUS"; ids: string[]; status: ProductStatus; updatedAt: string }
  | { type: "CATEGORY_CREATE"; category: AdminCategory }
  | { type: "CATEGORY_UPDATE"; id: string; changes: Partial<AdminCategory> }
  | { type: "CATEGORY_DELETE"; id: string }
  | { type: "CATEGORY_REORDER"; orderedIds: string[] }
  | { type: "BRAND_CREATE"; brand: AdminBrand }
  | { type: "BRAND_UPDATE"; id: string; changes: Partial<AdminBrand> }
  | { type: "BRAND_DELETE"; id: string }
  | { type: "USER_CREATE"; user: AdminUser }
  | { type: "USER_UPDATE"; id: string; changes: Partial<AdminUser> }
  | { type: "USER_DELETE"; id: string }
  | { type: "USER_SET_STATUS"; id: string; status: UserStatus }
  | { type: "ORDER_CREATE"; order: AdminOrder }
  | { type: "ORDER_UPDATE"; id: string; changes: Partial<AdminOrder>; updatedAt: string }
  | { type: "ORDER_DELETE"; id: string }
  | { type: "ORDER_SET_STATUS"; id: string; status: AdminOrderStatus; updatedAt: string }
  | { type: "RESELLER_CREATE"; reseller: AdminReseller }
  | { type: "RESELLER_UPDATE"; id: string; changes: Partial<AdminReseller>; updatedAt: string }
  | { type: "RESELLER_DELETE"; id: string }
  | { type: "RESELLER_SET_STATUS"; id: string; status: ResellerStatus; updatedAt: string }
  | { type: "COUPON_CREATE"; coupon: AdminCoupon }
  | { type: "COUPON_UPDATE"; id: string; changes: Partial<AdminCoupon>; updatedAt: string }
  | { type: "COUPON_DELETE"; id: string }
  | { type: "COUPON_TOGGLE"; id: string; active: boolean; updatedAt: string }
  | { type: "MEDIA_CREATE"; asset: MediaAsset }
  | { type: "MEDIA_UPDATE"; id: string; changes: Partial<MediaAsset> }
  | { type: "MEDIA_DELETE"; ids: string[] }
  | { type: "HOMEPAGE_UPDATE_SECTION"; id: string; changes: Partial<Omit<HomepageSection, "content">> }
  | { type: "HOMEPAGE_UPDATE_CONTENT"; id: string; content: HomepageSectionContent }
  | { type: "HOMEPAGE_TOGGLE_SECTION"; id: string }
  | { type: "HOMEPAGE_MOVE_SECTION"; id: string; direction: "up" | "down" }
  | { type: "SETTINGS_UPDATE"; changes: Partial<StoreSettings> }
  | { type: "COMMISSION_RULE_CREATE"; rule: CommissionRule }
  | { type: "COMMISSION_RULE_UPDATE"; id: string; changes: Partial<CommissionRule> }
  | { type: "COMMISSION_RULE_DELETE"; id: string }
  | { type: "WALLET_TRANSACTION_CREATE"; transaction: WalletTransaction }
  | { type: "WITHDRAWAL_CREATE"; request: WithdrawalRequest }
  | { type: "WITHDRAWAL_UPDATE"; id: string; changes: Partial<WithdrawalRequest>; updatedAt: string };

function updateById<T extends { id: string }>(items: T[], id: string, changes: Partial<T>): T[] {
  return items.map((item) => (item.id === id ? { ...item, ...changes } : item));
}

/** Swaps a section with its neighbour and renormalizes `position`. */
function moveSection(
  sections: HomepageSection[],
  id: string,
  direction: "up" | "down",
): HomepageSection[] {
  const ordered = [...sections].sort((a, b) => a.position - b.position);
  const index = ordered.findIndex((section) => section.id === id);
  if (index === -1) return sections;
  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= ordered.length) return sections;
  [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
  return ordered.map((section, position) => ({ ...section, position }));
}

export function adminReducer(state: AdminState, action: AdminAction): AdminState {
  switch (action.type) {
    case "HYDRATE":
    case "RESET":
      return action.state;

    // --- Products ---
    case "PRODUCT_CREATE":
      return { ...state, products: [action.product, ...state.products] };
    case "PRODUCT_UPDATE":
      return {
        ...state,
        products: updateById(state.products, action.id, {
          ...action.changes,
          updatedAt: action.updatedAt,
        }),
      };
    case "PRODUCT_DELETE": {
      const remove = new Set(action.ids);
      return { ...state, products: state.products.filter((p) => !remove.has(p.id)) };
    }
    case "PRODUCT_SET_STATUS": {
      const update = new Set(action.ids);
      return {
        ...state,
        products: state.products.map((p) =>
          update.has(p.id) ? { ...p, status: action.status, updatedAt: action.updatedAt } : p,
        ),
      };
    }

    // --- Categories ---
    case "CATEGORY_CREATE": {
      const maxPosition = state.categories.reduce((max, c) => Math.max(max, c.position), -1);
      return {
        ...state,
        categories: [...state.categories, { ...action.category, position: maxPosition + 1 }],
      };
    }
    case "CATEGORY_UPDATE":
      return { ...state, categories: updateById(state.categories, action.id, action.changes) };
    case "CATEGORY_DELETE":
      return {
        ...state,
        categories: state.categories.filter((c) => c.id !== action.id),
      };
    case "CATEGORY_REORDER": {
      const position = new Map(action.orderedIds.map((id, index) => [id, index]));
      return {
        ...state,
        categories: state.categories.map((c) => ({
          ...c,
          position: position.get(c.id) ?? c.position,
        })),
      };
    }

    // --- Brands ---
    case "BRAND_CREATE":
      return { ...state, brands: [...state.brands, action.brand] };
    case "BRAND_UPDATE":
      return { ...state, brands: updateById(state.brands, action.id, action.changes) };
    case "BRAND_DELETE":
      return { ...state, brands: state.brands.filter((b) => b.id !== action.id) };

    // --- Users ---
    case "USER_CREATE":
      return { ...state, users: [action.user, ...state.users] };
    case "USER_UPDATE":
      return { ...state, users: updateById(state.users, action.id, action.changes) };
    case "USER_DELETE":
      return { ...state, users: state.users.filter((u) => u.id !== action.id) };
    case "USER_SET_STATUS":
      return { ...state, users: updateById(state.users, action.id, { status: action.status }) };

    // --- Orders ---
    case "ORDER_CREATE":
      return { ...state, orders: [action.order, ...state.orders] };
    case "ORDER_UPDATE":
      return {
        ...state,
        orders: updateById(state.orders, action.id, {
          ...action.changes,
          updatedAt: action.updatedAt,
        }),
      };
    case "ORDER_DELETE":
      return { ...state, orders: state.orders.filter((o) => o.id !== action.id) };
    case "ORDER_SET_STATUS":
      return {
        ...state,
        orders: updateById(state.orders, action.id, {
          status: action.status,
          updatedAt: action.updatedAt,
        }),
      };

    // --- Resellers ---
    case "RESELLER_CREATE":
      return { ...state, resellers: [action.reseller, ...state.resellers] };
    case "RESELLER_UPDATE":
      return {
        ...state,
        resellers: updateById(state.resellers, action.id, {
          ...action.changes,
          updatedAt: action.updatedAt,
        }),
      };
    case "RESELLER_DELETE":
      return {
        ...state,
        resellers: state.resellers.filter((r) => r.id !== action.id),
      };
    case "RESELLER_SET_STATUS":
      return {
        ...state,
        resellers: updateById(state.resellers, action.id, {
          status: action.status,
          updatedAt: action.updatedAt,
        }),
      };

    // --- Coupons ---
    case "COUPON_CREATE":
      return { ...state, coupons: [action.coupon, ...state.coupons] };
    case "COUPON_UPDATE":
      return {
        ...state,
        coupons: updateById(state.coupons, action.id, {
          ...action.changes,
          updatedAt: action.updatedAt,
        }),
      };
    case "COUPON_DELETE":
      return { ...state, coupons: state.coupons.filter((c) => c.id !== action.id) };
    case "COUPON_TOGGLE":
      return {
        ...state,
        coupons: updateById(state.coupons, action.id, {
          active: action.active,
          updatedAt: action.updatedAt,
        }),
      };

    // --- Media ---
    case "MEDIA_CREATE":
      return { ...state, media: [action.asset, ...state.media] };
    case "MEDIA_UPDATE":
      return {
        ...state,
        media: updateById(state.media, action.id, action.changes),
      };
    case "MEDIA_DELETE": {
      const remove = new Set(action.ids);
      return { ...state, media: state.media.filter((m) => !remove.has(m.id)) };
    }

    // --- Homepage ---
    case "HOMEPAGE_UPDATE_SECTION":
      return {
        ...state,
        homepage: {
          sections: updateById<HomepageSection>(
            state.homepage.sections,
            action.id,
            action.changes,
          ),
        },
      };
    case "HOMEPAGE_UPDATE_CONTENT":
      return {
        ...state,
        homepage: {
          sections: state.homepage.sections.map((section) =>
            section.id === action.id ? { ...section, content: action.content } : section,
          ),
        },
      };
    case "HOMEPAGE_TOGGLE_SECTION":
      return {
        ...state,
        homepage: {
          sections: state.homepage.sections.map((section) =>
            section.id === action.id ? { ...section, enabled: !section.enabled } : section,
          ),
        },
      };
    case "HOMEPAGE_MOVE_SECTION":
      return {
        ...state,
        homepage: { sections: moveSection(state.homepage.sections, action.id, action.direction) },
      };

    // --- Settings ---
    case "SETTINGS_UPDATE":
      return { ...state, settings: { ...state.settings, ...action.changes } };

    // --- Commission Rules ---
    case "COMMISSION_RULE_CREATE":
      return { ...state, commissionRules: [action.rule, ...state.commissionRules] };
    case "COMMISSION_RULE_UPDATE":
      return {
        ...state,
        commissionRules: updateById(state.commissionRules, action.id, action.changes),
      };
    case "COMMISSION_RULE_DELETE":
      return {
        ...state,
        commissionRules: state.commissionRules.filter((r) => r.id !== action.id),
      };

    // --- Wallet Transactions ---
    case "WALLET_TRANSACTION_CREATE":
      return {
        ...state,
        walletTransactions: [action.transaction, ...state.walletTransactions],
      };

    // --- Withdrawals ---
    case "WITHDRAWAL_CREATE":
      return { ...state, withdrawals: [action.request, ...state.withdrawals] };
    case "WITHDRAWAL_UPDATE":
      return {
        ...state,
        withdrawals: updateById(state.withdrawals, action.id, {
          ...action.changes,
          updatedAt: action.updatedAt,
        }),
      };

    default:
      return state;
  }
}
