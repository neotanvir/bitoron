"use client";

import { useEffect } from "react";
import { AlertCircle } from "lucide-react";
import Button from "@/components/ui/Button";

/**
 * Root error boundary — catches unhandled runtime errors in any route,
 * preventing a full white-screen crash. Lets users retry or go home.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[RootErrorBoundary]", error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <AlertCircle className="size-12 text-accent-500" aria-hidden="true" />
      <div>
        <h1 className="text-xl font-bold text-ink-900">Something went wrong</h1>
        <p className="mt-1 text-sm text-ink-500">
          {error.message || "An unexpected error occurred. Please try again."}
        </p>
      </div>
      <div className="flex gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button href="/" variant="secondary">
          Go home
        </Button>
      </div>
    </div>
  );
}
