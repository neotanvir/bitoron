"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ActionMenu from "@/components/admin/ActionMenu";
import { deleteReviewAction, moderateReviewAction } from "@/app/actions/reviewActions";

interface ReviewModerationActionsProps {
  reviewId: string;
  status: "PENDING" | "PUBLISHED" | "REJECTED";
}

/**
 * Publish / reject / delete controls for one review row.
 *
 * Each action targets a single review id — there is no bulk or predicate-based
 * path. Authorisation, the aggregate recompute and the audit entry all happen
 * server-side in the actions; this component only dispatches and refreshes.
 */
export default function ReviewModerationActions({ reviewId, status }: ReviewModerationActionsProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<{ success: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.success) router.refresh();
      else setError(result.error ?? "Action failed.");
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <ActionMenu
        items={[
          {
            label: "Publish",
            disabled: pending || status === "PUBLISHED",
            onSelect: () => run(() => moderateReviewAction(reviewId, "PUBLISHED")),
          },
          {
            label: "Reject",
            disabled: pending || status === "REJECTED",
            onSelect: () => run(() => moderateReviewAction(reviewId, "REJECTED")),
          },
          {
            label: "Delete",
            danger: true,
            disabled: pending,
            onSelect: () => run(() => deleteReviewAction(reviewId)),
          },
        ]}
      />
      {error && (
        <span role="alert" className="max-w-[12rem] text-right text-[11px] text-rose-600">
          {error}
        </span>
      )}
    </div>
  );
}
