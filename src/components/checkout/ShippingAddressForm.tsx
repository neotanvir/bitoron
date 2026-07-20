"use client";

import TextField from "@/components/checkout/TextField";
import type { FieldErrors, ShippingAddress } from "@/lib/checkout";

interface ShippingAddressFormProps {
  value: ShippingAddress;
  errors: FieldErrors<ShippingAddress>;
  onChange: (patch: Partial<ShippingAddress>) => void;
}

export default function ShippingAddressForm({
  value,
  errors,
  onChange,
}: ShippingAddressFormProps) {
  return (
    <section aria-labelledby="shipping-heading" className="flex flex-col gap-4">
      <h2 id="shipping-heading" className="text-lg font-bold text-ink-900">
        Shipping Address
      </h2>

      <TextField
        label="Address"
        value={value.line1}
        onChange={(line1) => onChange({ line1 })}
        error={errors.line1}
        autoComplete="address-line1"
        placeholder="House, road, area"
        required
      />

      <TextField
        label="Address line 2 (optional)"
        value={value.line2}
        onChange={(line2) => onChange({ line2 })}
        autoComplete="address-line2"
        placeholder="Apartment, landmark"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="City"
          value={value.city}
          onChange={(city) => onChange({ city })}
          error={errors.city}
          autoComplete="address-level2"
          required
        />
        <TextField
          label="District"
          value={value.district}
          onChange={(district) => onChange({ district })}
          error={errors.district}
          autoComplete="address-level1"
          required
        />
        <TextField
          label="Postcode"
          inputMode="numeric"
          value={value.postcode}
          onChange={(postcode) => onChange({ postcode })}
          error={errors.postcode}
          autoComplete="postal-code"
          placeholder="1207"
          required
        />
      </div>
    </section>
  );
}
