export interface CourierCompany {
  id: string;
  name: string;
}

/**
 * Courier companies available for order fulfilment. Shared by the (placeholder)
 * Courier module and the order form's courier selector. A future Courier module
 * will make these editable and API-connected; for now they're a static list.
 */
export const COURIER_COMPANIES: CourierCompany[] = [
  { id: "pathao", name: "Pathao Courier" },
  { id: "steadfast", name: "Steadfast" },
  { id: "redx", name: "RedX" },
  { id: "sundarban", name: "Sundarban Courier" },
  { id: "ecourier", name: "eCourier" },
  { id: "paperfly", name: "Paperfly" },
  { id: "pickup", name: "Store Pickup" },
];

export function courierName(id: string): string {
  return COURIER_COMPANIES.find((courier) => courier.id === id)?.name ?? id;
}
