"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import { useToast } from "@/components/ui/ToastProvider";
import { sendTestEmailAction } from "@/app/actions/admin/settingsActions";

/**
 * Simple SMTP connectivity check for the settings page — sends a single
 * test email via the `system` (noreply@) sender and reports back whether it
 * actually went out. No persisted setting here (nothing to save); every
 * attempt is still recorded in `EmailLog` by `sendEmail()` itself.
 */
export default function TestEmailForm() {
  const { success, error } = useToast();
  const [to, setTo] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSend() {
    setSending(true);
    const result = await sendTestEmailAction(to);
    setSending(false);

    if (!result.success) {
      error(result.error);
      return;
    }
    success(`Test email sent to ${to.trim()}.`);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-ink-500">
        Sends a one-off test email from noreply@bitoron.bd using the SMTP settings configured on
        the server. Use this to confirm outbound mail is working after updating credentials.
      </p>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <TextField
            label="Send test email to"
            type="email"
            value={to}
            onChange={setTo}
            placeholder="you@example.com"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
        <Button onClick={handleSend} disabled={sending || !to.trim()}>
          {sending ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Sending…
            </>
          ) : (
            "Send Test Email"
          )}
        </Button>
      </div>
    </div>
  );
}
