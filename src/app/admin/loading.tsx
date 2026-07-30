import { Loader2 } from "lucide-react";

/** Admin loading skeleton — shown while admin pages fetch from the DB. */
export default function AdminLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center gap-2 text-ink-400">
      <Loader2 className="size-6 animate-spin" aria-hidden="true" />
      <span className="text-sm">Loading dashboard…</span>
    </div>
  );
}
