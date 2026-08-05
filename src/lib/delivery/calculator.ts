import "server-only";
import { resolveDeliveryZone, type DeliveryZoneType } from "./index";
import { getDeliveryCharges } from "./settings";

export interface DeliveryFeeResult {
  zoneType: DeliveryZoneType;
  fee: number;
}

/**
 * The single shared delivery calculator. Every order-creation path
 * (storefront checkout, admin manual orders, reseller panel orders) must
 * call this instead of computing or hardcoding a shipping fee itself —
 * it's the only place that resolves a district to a zone and reads the
 * admin-configured rate for it, so all three paths can never disagree.
 */
export async function calculateDeliveryFee(
  district: string,
  cityOrUpazila?: string,
): Promise<DeliveryFeeResult> {
  const zoneType = resolveDeliveryZone(district, cityOrUpazila);
  const charges = await getDeliveryCharges();
  return { zoneType, fee: charges[zoneType] };
}
