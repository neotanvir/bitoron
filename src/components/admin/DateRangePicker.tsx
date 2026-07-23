"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import {
  computeRange,
  DATE_RANGE_PRESETS,
  type DateRange,
  type DateRangePreset,
} from "@/lib/admin";

interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
}

function toInputValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Reusable date-range control (Meta Ads Manager style): quick presets plus a
 * custom range. Emits a computed `DateRange`; reuse anywhere metrics need to be
 * scoped to a period (dashboard today, future reports).
 */
export default function DateRangePicker({ value, onChange }: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [customStart, setCustomStart] = useState(() => toInputValue(value.start));
  const [customEnd, setCustomEnd] = useState(() => toInputValue(value.end));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function selectPreset(preset: DateRangePreset) {
    if (preset === "custom") return; // handled by the Apply button
    onChange(computeRange(preset));
    setOpen(false);
  }

  function applyCustom() {
    if (!customStart || !customEnd) return;
    onChange(computeRange("custom", { start: customStart, end: customEnd }));
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        className="flex h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-ink-800 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        <CalendarDays className="size-4 text-ink-500" aria-hidden="true" />
        <span>{value.label}</span>
        <ChevronDown className="size-4 text-ink-400" aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-64 overflow-hidden rounded-xl border border-gray-100 bg-white p-1.5 shadow-lg">
          <ul className="flex flex-col">
            {DATE_RANGE_PRESETS.filter((p) => p.value !== "custom").map((preset) => {
              const active = value.preset === preset.value;
              return (
                <li key={preset.value}>
                  <button
                    type="button"
                    onClick={() => selectPreset(preset.value)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      active
                        ? "bg-primary-50 font-semibold text-primary-700"
                        : "text-ink-700 hover:bg-gray-50"
                    }`}
                  >
                    {preset.label}
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="mt-1.5 border-t border-gray-100 p-2">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">
              Custom range
            </p>
            <div className="flex flex-col gap-2">
              <label className="flex items-center justify-between gap-2 text-xs text-ink-600">
                From
                <input
                  type="date"
                  value={customStart}
                  max={customEnd}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-9 rounded-lg border border-gray-200 px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-xs text-ink-600">
                To
                <input
                  type="date"
                  value={customEnd}
                  min={customStart}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-9 rounded-lg border border-gray-200 px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                />
              </label>
              <button
                type="button"
                onClick={applyCustom}
                className="h-9 rounded-lg bg-primary-600 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
