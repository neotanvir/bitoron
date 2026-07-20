import type { DeliveryMethod, DeliveryMethodId } from "./types";

export const deliveryMethods: DeliveryMethod[] = [
  {
    id: "standard",
    label: "Standard Delivery",
    description: "Delivered to your door across Bangladesh",
    fee: 60,
    etaDays: "3-5 days",
  },
  {
    id: "express",
    label: "Express Delivery",
    description: "Priority handling and faster dispatch",
    fee: 120,
    etaDays: "1-2 days",
  },
];

export const DEFAULT_DELIVERY_METHOD_ID: DeliveryMethodId = "standard";

export function getDeliveryMethod(id: DeliveryMethodId): DeliveryMethod {
  return deliveryMethods.find((method) => method.id === id) ?? deliveryMethods[0];
}
