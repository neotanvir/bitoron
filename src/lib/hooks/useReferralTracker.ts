"use client";

import { useEffect, useState } from "react";

const REFERRAL_STORAGE_KEY = "bitoron_active_ref_code";

export function useReferralTracker() {
  const [activeRefCode, setActiveRefCode] = useState<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Check URL parameters for ?ref=CODE or ?referral=CODE
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get("ref") || params.get("referral");

    if (refParam) {
      const sanitized = refParam.trim().toUpperCase();
      try {
        localStorage.setItem(REFERRAL_STORAGE_KEY, sanitized);
        setActiveRefCode(sanitized);
      } catch {
        // Non-fatal
      }
    } else {
      try {
        const stored = localStorage.getItem(REFERRAL_STORAGE_KEY);
        if (stored) setActiveRefCode(stored);
      } catch {
        // Non-fatal
      }
    }
  }, []);

  return { activeRefCode };
}
