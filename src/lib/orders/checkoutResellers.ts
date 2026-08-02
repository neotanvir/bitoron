/**
 * Reseller attribution options offered at checkout.
 *
 * Storefront checkout must NOT depend on the admin store (the admin store is
 * only mounted under `/admin`). This is a small, static, storefront-safe list
 * used purely for mock reseller attribution until real auth provides the
 * signed-in reseller context. The ids/names intentionally mirror the admin
 * seeds so an attributed order resolves to a recognisable reseller in the
 * admin dashboard.
 *
 * When real auth lands, replace `checkoutResellerOptions` with the current
 * user's reseller profile (or null) — no checkout UI change required.
 */
export interface CheckoutResellerOption {
  id: string;
  fullName: string;
  resellerCode: string;
  referralCode?: string;
}

export const checkoutResellerOptions: CheckoutResellerOption[] = [
  { id: "res_001", fullName: "Nusrat Jahan", resellerCode: "NUSRAT10", referralCode: "NUSRAT10" },
  { id: "res_002", fullName: "Rakib Hasan", resellerCode: "RAKIB15", referralCode: "RAKIB15" },
  { id: "res_006", fullName: "Arif Chowdhury", resellerCode: "ARIF18", referralCode: "ARIF18" },
  { id: "res_010", fullName: "Tanvir Ahmed", resellerCode: "TANVIR20", referralCode: "TANVIR20" },
];
