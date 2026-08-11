"use client";

import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import { useToast } from "@/components/ui/ToastProvider";
import { updateOrderNotificationReceiversAction } from "@/app/actions/admin/settingsActions";

interface OrderNotificationReceiversFormProps {
  initialEmails: string[];
}

/**
 * Manages the mandatory internal order-notification receiver list (Phase
 * 4A) — every address here gets an email on every new order, independent of
 * whether the order itself has a customer email on file. ADMIN/SUPER_ADMIN
 * only (enforced server-side by `updateOrderNotificationReceiversAction`).
 */
export default function OrderNotificationReceiversForm({
  initialEmails,
}: OrderNotificationReceiversFormProps) {
  const { success, error } = useToast();
  const [emails, setEmails] = useState<string[]>(initialEmails.length > 0 ? initialEmails : [""]);
  const [saving, setSaving] = useState(false);

  function updateAt(index: number, value: string) {
    setEmails((prev) => prev.map((email, i) => (i === index ? value : email)));
  }

  function removeAt(index: number) {
    setEmails((prev) => prev.filter((_, i) => i !== index));
  }

  function addRow() {
    setEmails((prev) => [...prev, ""]);
  }

  async function handleSave() {
    setSaving(true);
    const result = await updateOrderNotificationReceiversAction(emails);
    setSaving(false);

    if (!result.success) {
      error(result.error);
      return;
    }
    setEmails(result.emails.length > 0 ? result.emails : [""]);
    success("Order notification receivers updated.");
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-ink-500">
        Every address below receives an email whenever a new order is placed (and when one is
        cancelled) — regardless of whether the customer provided their own email. Add as many as
        needed; a business inbox works too, it doesn&apos;t need to be a login account.
      </p>

      <div className="flex flex-col gap-2">
        {emails.map((email, index) => (
          <div key={index} className="flex items-center gap-2">
            <div className="flex-1">
              <TextField
                label=""
                type="email"
                value={email}
                onChange={(v) => updateAt(index, v)}
                placeholder="orders@bitoron.bd"
              />
            </div>
            <button
              type="button"
              onClick={() => removeAt(index)}
              disabled={emails.length === 1 && !email}
              aria-label="Remove receiver email"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-400 hover:bg-gray-50 hover:text-accent-500 disabled:opacity-40"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addRow}
        className="flex w-fit items-center gap-1.5 text-xs font-semibold text-primary-600 hover:text-primary-700"
      >
        <Plus className="size-3.5" aria-hidden="true" />
        Add another receiver
      </button>

      <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : (
            "Save Receivers"
          )}
        </Button>
      </div>
    </div>
  );
}
