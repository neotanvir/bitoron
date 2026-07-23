"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from "react";
import { CheckCircle2, Info, X } from "lucide-react";
import { adminReducer, type AdminAction } from "./reducer";
import { loadState, saveState } from "./persistence";
import { seedState } from "./seed";
import type { AdminState } from "./types";

export type ToastTone = "success" | "info";

interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

interface AdminStoreContextValue {
  state: AdminState;
  dispatch: Dispatch<AdminAction>;
  /** True once localStorage has been read — gates persistence and "loading" UI. */
  hydrated: boolean;
  notify: (message: string, tone?: ToastTone) => void;
}

export const AdminStoreContext = createContext<AdminStoreContextValue | null>(null);

let toastId = 0;

export default function AdminStoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(adminReducer, undefined, seedState);
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Hydrate from localStorage after mount (first client render matches the
  // server's seed render, so there's no hydration mismatch).
  useEffect(() => {
    const stored = loadState();
    if (stored) dispatch({ type: "HYDRATE", state: stored });
    setHydrated(true);
  }, []);

  // Persist on every change, but only after the initial hydration read.
  useEffect(() => {
    if (!hydrated) return;
    saveState(state);
  }, [state, hydrated]);

  const notify = useCallback((message: string, tone: ToastTone = "success") => {
    const id = ++toastId;
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 3200);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  return (
    <AdminStoreContext.Provider value={{ state, dispatch, hydrated, notify }}>
      {children}

      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-xs flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-gray-100 bg-white px-3.5 py-3 shadow-lg"
          >
            {toast.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-600" aria-hidden="true" />
            ) : (
              <Info className="mt-0.5 size-4 shrink-0 text-primary-600" aria-hidden="true" />
            )}
            <p className="flex-1 text-sm text-ink-800">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss"
              className="text-ink-400 transition-colors hover:text-ink-700"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </AdminStoreContext.Provider>
  );
}
