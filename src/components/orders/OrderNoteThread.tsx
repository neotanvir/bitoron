"use client";

import { useEffect, useState } from "react";
import TextField from "@/components/ui/TextField";
import Button from "@/components/ui/Button";
import { formatDateTime } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/admin/rbac";
import {
  getOrderNoteThreadAction,
  addOrderNoteAction,
  type OrderNoteEntry,
} from "@/app/actions/orders/orderNoteActions";

interface OrderNoteThreadProps {
  orderId: string;
  /** Shows the "visible to reseller" toggle — only meaningful for an
   * ADMIN/SUPER_ADMIN composer; MANAGER and RESELLER notes are always
   * operational/visible, forced server-side regardless of this prop. */
  viewerIsAdminTier?: boolean;
}

function labelFor(note: OrderNoteEntry): string {
  if (note.createdByName) {
    return note.createdByRole ? `${note.createdByName} (${ROLE_LABELS[note.createdByRole]})` : note.createdByName;
  }
  return note.authorRole === "RESELLER" ? "Reseller" : "Admin";
}

/**
 * The order conversation thread — shared between the admin order detail
 * view and the reseller dashboard, so both sides render identical data
 * instead of the admin side's previous flattened-text summary. Read access
 * and write authorization (including MANAGER's operational-only,
 * never-private restriction) are fully enforced server-side in
 * `orderNoteActions.ts` — this component renders whatever the server
 * returns for the current viewer.
 */
export default function OrderNoteThread({ orderId, viewerIsAdminTier = false }: OrderNoteThreadProps) {
  const [notes, setNotes] = useState<OrderNoteEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [visibleToReseller, setVisibleToReseller] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  async function refresh() {
    const result = await getOrderNoteThreadAction(orderId);
    if (!result.success) {
      setLoadError(result.error ?? "Failed to load conversation.");
      return;
    }
    setLoadError(null);
    setNotes(result.notes);
  }

  useEffect(() => {
    setNotes(null);
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  async function handleSend() {
    if (!draft.trim()) return;
    setSending(true);
    setSendError(null);
    const result = await addOrderNoteAction({
      orderId,
      note: draft.trim(),
      visibleToReseller: viewerIsAdminTier ? visibleToReseller : undefined,
    });
    setSending(false);

    if (!result.success) {
      setSendError(result.error ?? "Failed to send message.");
      return;
    }
    setDraft("");
    setVisibleToReseller(false);
    await refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {loadError && <p className="text-xs font-medium text-accent-500">{loadError}</p>}

      {notes === null ? (
        <p className="text-xs text-ink-400">Loading conversation…</p>
      ) : notes.length === 0 ? (
        <p className="text-xs text-ink-400">No messages yet on this order.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {notes.map((note) => (
            <div
              key={note.id}
              className={`rounded-xl p-3 text-sm ${
                note.authorRole === "RESELLER" ? "bg-primary-50 text-ink-900" : "bg-gray-100 text-ink-900"
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                {labelFor(note)} · {formatDateTime(new Date(note.createdAt))}
                {note.isPrivate ? " · Internal" : ""}
              </p>
              <p className="mt-1">{note.note}</p>
            </div>
          ))}
        </div>
      )}

      {sendError && <p className="text-xs font-medium text-accent-500">{sendError}</p>}

      <div className="flex flex-col gap-2 border-t border-gray-100 pt-3">
        {viewerIsAdminTier && (
          <label className="flex items-center gap-2 text-xs text-ink-600">
            <input
              type="checkbox"
              checked={visibleToReseller}
              onChange={(event) => setVisibleToReseller(event.target.checked)}
              className="size-3.5 rounded border-gray-300"
            />
            Visible to reseller (otherwise internal-only)
          </label>
        )}
        <div className="flex items-end gap-2">
          <TextField
            label="Message"
            className="flex-1"
            value={draft}
            onChange={setDraft}
            placeholder="Write a message…"
          />
          <Button onClick={handleSend} disabled={sending || !draft.trim()}>
            {sending ? "Sending…" : "Send"}
          </Button>
        </div>
      </div>
    </div>
  );
}
