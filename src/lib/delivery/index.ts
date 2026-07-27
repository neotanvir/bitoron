export type DeliveryZoneType = "insideDhaka" | "dhakaPeripheral" | "outsideDhaka";

export interface DeliveryZoneConfig {
  name: string;
  charge: number;
  eta: string;
}

export interface DeliveryConfig {
  insideDhaka: DeliveryZoneConfig;
  dhakaPeripheral: DeliveryZoneConfig;
  outsideDhaka: DeliveryZoneConfig;
  sameDayAvailable: boolean;
  sameDayEta: string;
}

export const DEFAULT_DELIVERY_CONFIG: DeliveryConfig = {
  insideDhaka: {
    name: "Inside Dhaka City",
    charge: 60,
    eta: "1–2 days",
  },
  dhakaPeripheral: {
    name: "Dhaka Surrounding Area (Savar, Keraniganj, Narayanganj)",
    charge: 100,
    eta: "2–3 days",
  },
  outsideDhaka: {
    name: "Outside Dhaka",
    charge: 130,
    eta: "3–5 days",
  },
  sameDayAvailable: true,
  sameDayEta: "Today (order before 12 PM)",
};

const STORAGE_KEY = "bitoron_delivery_config_v1";

/**
 * Resolves the delivery zone for a given district and upazila/city.
 * - Zone A (Inside Dhaka City): District = Dhaka (excluding Savar, Keraniganj, Dhamrai, Dohar, Nawabganj) -> ৳60
 * - Zone B (Dhaka Surrounding Area): Savar, Keraniganj, Narayanganj -> ৳100
 * - Zone C (Outside Dhaka / Outer Upazilas): All other districts + Dhamrai, Dohar, Nawabganj -> ৳130
 */
export function resolveDeliveryZone(
  district: string,
  cityOrUpazila?: string,
): DeliveryZoneType {
  const d = (district || "").trim().toLowerCase();
  const c = (cityOrUpazila || "").trim().toLowerCase();

  // Zone B: Dhaka Surrounding Area (Savar, Keraniganj, Narayanganj)
  if (
    d === "narayanganj" ||
    c.includes("narayanganj") ||
    c.includes("keraniganj") ||
    c.includes("savar")
  ) {
    return "dhakaPeripheral";
  }

  // Zone C: Specific outer upazilas of Dhaka District that MUST use ৳130 (Outside Dhaka rate)
  if (
    d === "dhaka" &&
    (c.includes("dhamrai") || c.includes("dohar") || c.includes("nawabganj"))
  ) {
    return "outsideDhaka";
  }

  // Zone A: Inside Dhaka City
  if (d === "dhaka") {
    return "insideDhaka";
  }

  // Zone C: Default / Outside Dhaka
  return "outsideDhaka";
}

/**
 * Computes delivery charge, label, and ETA for a location given a DeliveryConfig.
 */
export function calculateDeliveryCharge(
  district: string,
  cityOrUpazila?: string,
  config: DeliveryConfig = DEFAULT_DELIVERY_CONFIG,
): { zoneType: DeliveryZoneType; label: string; charge: number; eta: string } {
  const zoneType = resolveDeliveryZone(district, cityOrUpazila);
  const zone = config[zoneType] ?? DEFAULT_DELIVERY_CONFIG[zoneType];
  const label =
    zoneType === "insideDhaka"
      ? "Inside Dhaka City"
      : zoneType === "dhakaPeripheral"
        ? "Dhaka Surrounding Area"
        : "Outside Dhaka";

  return {
    zoneType,
    label,
    charge: zone.charge,
    eta: zone.eta,
  };
}

/** Reads stored delivery configuration from localStorage with fallback. */
export function getStoredDeliveryConfig(): DeliveryConfig {
  if (typeof window === "undefined") return DEFAULT_DELIVERY_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DELIVERY_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_DELIVERY_CONFIG,
      ...parsed,
      insideDhaka: { ...DEFAULT_DELIVERY_CONFIG.insideDhaka, ...parsed.insideDhaka },
      dhakaPeripheral: { ...DEFAULT_DELIVERY_CONFIG.dhakaPeripheral, ...parsed.dhakaPeripheral },
      outsideDhaka: { ...DEFAULT_DELIVERY_CONFIG.outsideDhaka, ...parsed.outsideDhaka },
    };
  } catch {
    return DEFAULT_DELIVERY_CONFIG;
  }
}

/** Saves updated delivery configuration to localStorage. */
export function saveDeliveryConfig(config: DeliveryConfig): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore quota errors
  }
}
