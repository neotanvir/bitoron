import type { DeliveryConfig } from "@/lib/admin/store/types";

/**
 * Default delivery configuration. Mirrors the admin Settings seed so the
 * storefront renders correct Inside/Outside Dhaka charges and ETAs without
 * needing the admin store (the storefront and admin run in separate provider
 * scopes today). When settings are wired to the storefront (via an API/cookie
 * later), swap `DEFAULT_DELIVERY_CONFIG` for the fetched value — the
 * `DeliveryInfo` component consumes the shape, not the source.
 */
export const DEFAULT_DELIVERY_CONFIG: DeliveryConfig = {
  insideDhaka: { charge: 70, eta: "1–2 days" },
  dhakaPeripheral: { charge: 100, eta: "2–3 days" },
  outsideDhaka: { charge: 130, eta: "3–5 days" },
  sameDayAvailable: true,
  sameDayEta: "Today (order before 12 PM)",
};
