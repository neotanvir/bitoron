"use client";

import { useEffect, useMemo, useState } from "react";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import { TextField, SelectField } from "@/components/admin/form";
import { formatTaka } from "@/lib/format";
import { createAdminOrderAction } from "@/app/actions/admin/orderActions";
import { getAdminUsersAction, type AdminUserRow } from "@/app/actions/admin/userActions";
import { getAdminProductsAction, type AdminProductListItem } from "@/app/actions/admin/catalogActions";
import { getAdminResellersAction, type AdminResellerListItem } from "@/app/actions/admin/resellerAdminActions";
import { useToast } from "@/components/ui/ToastProvider";
import BangladeshLocationSelect from "@/components/checkout/BangladeshLocationSelect";

interface DraftItem {
  key: string;
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
}

function emptyItem(): DraftItem {
  return { key: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, productId: "", productName: "", unitPrice: 0, quantity: 1 };
}

interface OrderFormModalProps {
  onClose: () => void;
  onCreated: () => void;
}

/**
 * Create-only order form. Reuses orderService.placeOrder via
 * createAdminOrderAction, so inventory/MSP rules match customer and
 * reseller checkout exactly — no separate "admin" pricing/stock logic.
 * Existing orders are never edited here (see OrderEditModal for that).
 */
export default function OrderFormModal({ onClose, onCreated }: OrderFormModalProps) {
  const { success, error: toastError } = useToast();

  const [customers, setCustomers] = useState<AdminUserRow[]>([]);
  const [products, setProducts] = useState<AdminProductListItem[]>([]);
  const [resellers, setResellers] = useState<AdminResellerListItem[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [postcode, setPostcode] = useState("");
  const [resellerId, setResellerId] = useState("");
  const [items, setItems] = useState<DraftItem[]>([emptyItem()]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getAdminUsersAction(), getAdminProductsAction(), getAdminResellersAction()]).then(
      ([usersRes, productsRes, resellersRes]) => {
        if (!active) return;
        if (usersRes.success) setCustomers(usersRes.users);
        if (productsRes.success) setProducts(productsRes.products);
        if (resellersRes.success) setResellers(resellersRes.resellers.filter((r) => r.status === "ACTIVE"));
        setLoadingOptions(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const customerOptions = useMemo(
    () => [
      { value: "", label: "New customer (enter details below)" },
      ...customers.map((u) => ({ value: u.id, label: `${u.name}${u.phone ? ` · ${u.phone}` : ""}` })),
    ],
    [customers],
  );

  const productOptions = useMemo(
    () => [
      { value: "", label: "Select a product…" },
      ...products.map((p) => ({ value: p.id, label: `${p.name} (${formatTaka(p.price)}, ${p.stockQuantity} in stock)` })),
    ],
    [products],
  );

  const resellerOptions = useMemo(
    () => [
      { value: "", label: "None (direct order)" },
      ...resellers.map((r) => ({ value: r.id, label: `${r.fullName}${r.resellerCode ? ` · ${r.resellerCode}` : ""}` })),
    ],
    [resellers],
  );

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  function handleCustomerChange(value: string) {
    setCustomerId(value);
    if (!value) return;
    const user = customers.find((u) => u.id === value);
    if (user) {
      setCustomerName(user.name);
      setPhone(user.phone ?? "");
      setEmail(user.email ?? "");
    }
  }

  function updateItem(key: string, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function setItemProduct(key: string, productId: string) {
    const product = products.find((p) => p.id === productId);
    updateItem(key, {
      productId,
      productName: product?.name ?? "",
      unitPrice: product?.price ?? 0,
    });
  }

  function addItem() {
    setItems((prev) => [...prev, emptyItem()]);
  }

  function removeItem(key: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.key !== key) : prev));
  }

  async function save() {
    if (!customerName.trim() || !phone.trim()) {
      setError("Customer name and phone are required.");
      return;
    }
    if (!line1.trim() || !district.trim() || !city.trim()) {
      setError("Shipping address, district, and city/upazila are required.");
      return;
    }
    if (items.some((item) => !item.productId)) {
      setError("Select a product for every item.");
      return;
    }
    setError(null);
    setSaving(true);

    const result = await createAdminOrderAction({
      customerId: customerId || null,
      customerName: customerName.trim(),
      phone: phone.trim(),
      email: email.trim() || null,
      shippingAddress: {
        line1: line1.trim(),
        line2: line2.trim() || null,
        city: city.trim(),
        district: district.trim(),
        postcode: postcode.trim(),
      },
      items: items.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
      })),
      resellerId: resellerId || null,
    });

    setSaving(false);
    if (!result.success) {
      setError(result.error ?? "Failed to create order.");
      toastError(result.error ?? "Failed to create order.");
      return;
    }
    success(`Order ${result.orderNumber} created`);
    onCreated();
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Create order"
      description="Add customer, products, and delivery details. Stock is checked and deducted the same way customer checkout works."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || loadingOptions}>
            {saving ? "Creating…" : "Create order"}
          </Button>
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
          <SelectField label="Customer" value={customerId} onChange={handleCustomerChange} options={customerOptions} />
          <SelectField
            label="Attribute to reseller (optional)"
            value={resellerId}
            onChange={setResellerId}
            options={resellerOptions}
          />
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <TextField label="Customer name" required value={customerName} onChange={setCustomerName} />
          <TextField label="Phone" required type="tel" value={phone} onChange={setPhone} />
          <TextField label="Email (optional)" type="email" value={email} onChange={setEmail} />
        </section>

        <section className="flex flex-col gap-4">
          <TextField label="Address" required value={line1} onChange={setLine1} placeholder="House, road, area" />
          <TextField label="Address line 2 (optional)" value={line2} onChange={setLine2} placeholder="Apartment, landmark" />
          <BangladeshLocationSelect
            districtValue={district}
            cityValue={city}
            districtError={error && !district ? "District is required" : undefined}
            cityError={error && !city ? "City / Upazila is required" : undefined}
            onDistrictChange={setDistrict}
            onCityChange={setCity}
          />
          <TextField label="Postcode (optional)" value={postcode} onChange={setPostcode} placeholder="1000" />
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink-900">Items</h3>
            <button
              type="button"
              onClick={addItem}
              className="text-xs font-semibold text-primary-600 transition-colors duration-150 hover:text-primary-700 active:scale-95"
            >
              + Add item
            </button>
          </div>
          {items.map((item) => (
            <div key={item.key} className="flex flex-col gap-3 rounded-lg border border-gray-100 p-3">
              <SelectField
                label="Product"
                value={item.productId}
                onChange={(value) => setItemProduct(item.key, value)}
                options={productOptions}
              />
              <div className="grid grid-cols-3 gap-3">
                <TextField
                  label="Qty"
                  type="number"
                  min={1}
                  value={String(item.quantity)}
                  onChange={(value) => updateItem(item.key, { quantity: Math.max(1, Math.round(Number(value) || 1)) })}
                />
                <TextField
                  label="Unit price"
                  type="number"
                  min={0}
                  value={String(item.unitPrice)}
                  onChange={(value) => updateItem(item.key, { unitPrice: Math.max(0, Number(value) || 0) })}
                />
                <div className="flex items-end">
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(item.key)}
                      className="h-11 text-xs font-semibold text-accent-500 transition-colors duration-150 hover:text-accent-600 active:scale-95"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </section>

        <section className="flex flex-col gap-1 rounded-xl border border-gray-100 bg-gray-50/70 p-4 text-sm">
          <div className="flex justify-between text-base font-bold text-ink-900">
            <span>Subtotal</span>
            <span>{formatTaka(subtotal)}</span>
          </div>
          <p className="text-xs text-ink-400">Shipping and final total are calculated on save.</p>
        </section>
      </div>
    </Modal>
  );
}
