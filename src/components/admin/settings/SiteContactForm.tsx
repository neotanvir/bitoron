"use client";

import { useState, useTransition } from "react";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import { updateSiteFooterContactInfoAction } from "@/app/actions/admin/settingsActions";
import type { SiteFooterContactInfo } from "@/lib/homepage/cmsSettings";
import { useToast } from "@/components/ui/ToastProvider";

interface SiteContactFormProps {
  initialContactInfo: SiteFooterContactInfo;
}

export default function SiteContactForm({ initialContactInfo }: SiteContactFormProps) {
  const [isPending, startTransition] = useTransition();
  const { success, error: toastError } = useToast();

  const [phone, setPhone] = useState(initialContactInfo.phone || "");
  const [whatsapp, setWhatsapp] = useState(initialContactInfo.whatsapp || "");
  const [email, setEmail] = useState(initialContactInfo.email || "");
  const [address, setAddress] = useState(initialContactInfo.address || "");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const res = await updateSiteFooterContactInfoAction({
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || undefined,
        email: email.trim(),
        address: address.trim() || undefined,
      });

      if (!res.success) {
        setErrorMessage(res.error);
        toastError(res.error);
        return;
      }

      success("Site contact & footer details saved successfully");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {errorMessage && (
        <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
          {errorMessage}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Support Phone Number"
          value={phone}
          onChange={setPhone}
          placeholder="e.g. +880 1700-000000"
          required
        />
        <TextField
          label="WhatsApp Hotline (Optional)"
          value={whatsapp}
          onChange={setWhatsapp}
          placeholder="e.g. +880 1700-000000"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Support Email Address"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder="e.g. support@bitoron.bd"
          required
        />
        <TextField
          label="Office Address (Optional)"
          value={address}
          onChange={setAddress}
          placeholder="e.g. Dhaka, Bangladesh"
        />
      </div>

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving Contact Details…" : "Save Contact Details"}
        </Button>
      </div>
    </form>
  );
}
