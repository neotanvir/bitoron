"use client";

import { useMemo, useState } from "react";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import { TextField, TextareaField, SelectField } from "@/components/admin/form";
import ListEditor from "@/components/admin/homepage/ListEditor";
import { formatTaka } from "@/lib/format";
import { COURIER_COMPANIES } from "@/lib/admin";
import {
  createId,
  orderItemTotal,
  orderSubtotal,
  useAdminService,
  useProducts,
  useUsers,
} from "@/lib/admin/store";
import type {
  AdminOrder,
  AdminOrderItem,
  AdminOrderStatus,
  OrderInput,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderSource,
} from "@/lib/admin/store";

const SOURCE_OPTIONS: { value: OrderSource; label: string }[] = [
  { value: "ADMIN", label: "Admin" },
  { value: "WEBSITE", label: "Website" },
  { value: "RESELLER", label: "Reseller" },
  { value: "FACEBOOK", label: "Facebook" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "PHONE", label: "Phone" },
];

const PAYMENT_METHOD_OPTIONS: { value: OrderPaymentMethod; label: string }[] = [
  { value: "COD", label: "Cash on Delivery" },
  { value: "BKASH", label: "bKash" },
  { value: "NAGAD", label: "Nagad" },
  { value: "CARD", label: "Card" },
  { value: "BANK", label: "Bank Transfer" },
];

const PAYMENT_STATUS_OPTIONS: { value: OrderPaymentStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "PAID", label: "Paid" },
  { value: "FAILED", label: "Failed" },
  { value: "REFUNDED", label: "Refunded" },
];

const ORDER_STATUS_OPTIONS: { value: AdminOrderStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "PROCESSING", label: "Processing" },
  { value: "PACKED", label: "Packed" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "RETURNED", label: "Returned" },
  { value: "REFUNDED", label: "Refunded" },
];

function newItem(): AdminOrderItem {
  return { id: createId("item"), productId: null, name: "", quantity: 1, price: 0, discount: 0 };
}

function initialInput(order: AdminOrder | null): OrderInput {
  if (order) {
    return {
      source: order.source,
      customerId: order.customerId,
      customerName: order.customerName,
      phone: order.phone,
      address: order.address,
      items: order.items.map((item) => ({ ...item })),
      shippingCharge: order.shippingCharge,
      courier: order.courier,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      status: order.status,
      notes: order.notes,
    };
  }
  return {
    source: "ADMIN",
    customerId: null,
    customerName: "",
    phone: "",
    address: "",
    items: [newItem()],
    shippingCharge: 60,
    courier: "",
    paymentMethod: "COD",
    paymentStatus: "PENDING",
    status: "PENDING",
    notes: "",
  };
}

interface OrderFormModalProps {
  order: AdminOrder | null;
  onClose: () => void;
}

/** Create/edit order form. Mount with a fresh `key` per open so state resets. */
export default function OrderFormModal({ order, onClose }: OrderFormModalProps) {
  const users = useUsers();
  const products = useProducts();
  const service = useAdminService();

  const [draft, setDraft] = useState<OrderInput>(() => initialInput(order));
  const [error, setError] = useState<string | null>(null);

  const productOptions = useMemo(
    () => [
      { value: "", label: "Custom item" },
      ...products.map((product) => ({ value: product.id, label: product.name })),
    ],
    [products],
  );

  const customerOptions = useMemo(
    () => [
      { value: "", label: "Guest customer" },
      ...users.map((user) => ({ value: user.id, label: `${user.name}${user.phone ? ` · ${user.phone}` : ""}` })),
    ],
    [users],
  );

  const subtotal = orderSubtotal(draft.items);
  const grandTotal = subtotal + draft.shippingCharge;

  function patch(update: Partial<OrderInput>) {
    setDraft((current) => ({ ...current, ...update }));
  }

  function handleCustomerChange(value: string) {
    if (!value) {
      patch({ customerId: null });
      return;
    }
    const user = users.find((u) => u.id === value);
    patch({
      customerId: value,
      customerName: user?.name ?? draft.customerName,
      phone: user?.phone ?? draft.phone,
    });
  }

  function save() {
    if (!draft.customerName.trim()) {
      setError("Customer name is required.");
      return;
    }
    if (!draft.phone.trim()) {
      setError("Phone number is required.");
      return;
    }
    if (draft.items.length === 0 || draft.items.some((item) => !item.name.trim())) {
      setError("Add at least one item, and give every item a name.");
      return;
    }
    setError(null);

    if (order) service.orders.update(order.id, draft);
    else service.orders.create(draft);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={order ? `Edit ${order.orderNumber}` : "Create order"}
      description="Add customer, products, and delivery details."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>{order ? "Save order" : "Create order"}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error && (
          <p role="alert" className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500">
            {error}
          </p>
        )}

        <section className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Order source"
            value={draft.source}
            onChange={(value) => patch({ source: value as OrderSource })}
            options={SOURCE_OPTIONS}
          />
          <SelectField
            label="Customer"
            value={draft.customerId ?? ""}
            onChange={handleCustomerChange}
            options={customerOptions}
          />
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Customer name"
            required
            value={draft.customerName}
            onChange={(customerName) => patch({ customerName })}
          />
          <TextField
            label="Phone"
            required
            type="tel"
            value={draft.phone}
            onChange={(phone) => patch({ phone })}
          />
          <div className="sm:col-span-2">
            <TextareaField
              label="Delivery address"
              value={draft.address}
              rows={2}
              onChange={(address) => patch({ address })}
            />
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-bold text-ink-900">Items</h3>
          <ListEditor<AdminOrderItem>
            items={draft.items}
            onChange={(items) => patch({ items })}
            createItem={newItem}
            addLabel="Add item"
            emptyLabel="No items yet."
            itemLabel={(item, index) => item.name || `Item ${index + 1}`}
            renderItem={(item, update) => (
              <div className="flex flex-col gap-3">
                <SelectField
                  label="Product"
                  value={item.productId ?? ""}
                  onChange={(value) => {
                    if (!value) {
                      update({ productId: null });
                      return;
                    }
                    const product = products.find((p) => p.id === value);
                    update({ productId: value, name: product?.name ?? "", price: product?.price ?? 0 });
                  }}
                  options={productOptions}
                />
                {item.productId === null && (
                  <TextField
                    label="Item name"
                    value={item.name}
                    onChange={(name) => update({ name })}
                  />
                )}
                <div className="grid grid-cols-3 gap-3">
                  <TextField
                    label="Qty"
                    type="number"
                    min={1}
                    value={String(item.quantity)}
                    onChange={(value) => update({ quantity: Math.max(1, Math.round(Number(value) || 1)) })}
                  />
                  <TextField
                    label="Unit price"
                    type="number"
                    min={0}
                    value={String(item.price)}
                    onChange={(value) => update({ price: Math.max(0, Number(value) || 0) })}
                  />
                  <TextField
                    label="Discount"
                    type="number"
                    min={0}
                    value={String(item.discount)}
                    onChange={(value) => update({ discount: Math.max(0, Number(value) || 0) })}
                  />
                </div>
                <p className="text-right text-xs font-medium text-ink-500">
                  Line total: {formatTaka(orderItemTotal(item))}
                </p>
              </div>
            )}
          />
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Shipping charge (৳)"
            type="number"
            min={0}
            value={String(draft.shippingCharge)}
            onChange={(value) => patch({ shippingCharge: Math.max(0, Number(value) || 0) })}
          />
          <SelectField
            label="Courier"
            value={draft.courier}
            onChange={(courier) => patch({ courier })}
            placeholder="Not assigned"
            options={COURIER_COMPANIES.map((courier) => ({ value: courier.id, label: courier.name }))}
          />
          <SelectField
            label="Payment method"
            value={draft.paymentMethod}
            onChange={(value) => patch({ paymentMethod: value as OrderPaymentMethod })}
            options={PAYMENT_METHOD_OPTIONS}
          />
          <SelectField
            label="Payment status"
            value={draft.paymentStatus}
            onChange={(value) => patch({ paymentStatus: value as OrderPaymentStatus })}
            options={PAYMENT_STATUS_OPTIONS}
          />
          <SelectField
            label="Order status"
            value={draft.status}
            onChange={(value) => patch({ status: value as AdminOrderStatus })}
            options={ORDER_STATUS_OPTIONS}
          />
        </section>

        <TextareaField
          label="Internal notes"
          value={draft.notes}
          rows={2}
          onChange={(notes) => patch({ notes })}
        />

        <section className="flex flex-col gap-1 rounded-xl border border-gray-100 bg-gray-50/70 p-4 text-sm">
          <div className="flex justify-between text-ink-600">
            <span>Subtotal</span>
            <span>{formatTaka(subtotal)}</span>
          </div>
          <div className="flex justify-between text-ink-600">
            <span>Shipping</span>
            <span>{formatTaka(draft.shippingCharge)}</span>
          </div>
          <div className="mt-1 flex justify-between border-t border-gray-200 pt-2 text-base font-bold text-ink-900">
            <span>Total</span>
            <span>{formatTaka(grandTotal)}</span>
          </div>
        </section>
      </div>
    </Modal>
  );
}
