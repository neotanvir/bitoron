"use client";

import TextField from "@/components/ui/TextField";
import BangladeshLocationSelect from "@/components/checkout/BangladeshLocationSelect";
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

      <BangladeshLocationSelect
        districtValue={value.district}
        cityValue={value.city}
        districtError={errors.district}
        cityError={errors.city}
        onDistrictChange={(district) => onChange({ district })}
        onCityChange={(city) => onChange({ city })}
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
    </section>
  );
}
