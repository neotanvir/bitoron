"use client";

import { useState, useTransition } from "react";
import Button from "@/components/ui/Button";
import { TextField, ToggleField } from "@/components/admin/form";
import { updateAdminHomepageStatsAction } from "@/app/actions/admin/homepageActions";
import type { HomepageStatItem, HomepageStatsConfig } from "@/lib/homepage/cmsSettings";
import { useToast } from "@/components/ui/ToastProvider";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

interface StatsEditorProps {
  initialConfig: HomepageStatsConfig;
}

const ICON_OPTIONS = [
  { value: "Users", label: "Users / Resellers" },
  { value: "Package", label: "Package / Orders" },
  { value: "ShoppingCart", label: "Shopping Cart / Products" },
  { value: "TrendingUp", label: "Trending Up / Profit" },
  { value: "ShieldCheck", label: "Shield / Trust & Guarantee" },
  { value: "Headset", label: "Headset / Support" },
  { value: "Truck", label: "Truck / Delivery" },
  { value: "BadgeDollarSign", label: "Dollar / Earnings" },
];

export default function StatsEditor({ initialConfig }: StatsEditorProps) {
  const [isPending, startTransition] = useTransition();
  const { success, error: toastError } = useToast();

  const [stats, setStats] = useState<HomepageStatItem[]>(
    [...(initialConfig.stats || [])].sort((a, b) => a.position - b.position),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function addStat() {
    const newId = `stat-${Date.now()}`;
    const newStat: HomepageStatItem = {
      id: newId,
      title: `Stat ${stats.length + 1}`,
      value: "100+",
      iconName: "Users",
      enabled: true,
      position: stats.length + 1,
    };
    setStats((prev) => [...prev, newStat]);
  }

  function updateStat(id: string, updates: Partial<HomepageStatItem>) {
    setStats((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updates } : s)),
    );
  }

  function removeStat(id: string) {
    setStats((prev) => prev.filter((s) => s.id !== id));
  }

  function moveStat(index: number, direction: "up" | "down") {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= stats.length) return;

    const newArr = [...stats];
    const temp = newArr[index];
    newArr[index] = newArr[targetIndex];
    newArr[targetIndex] = temp;

    const reordered = newArr.map((s, i) => ({ ...s, position: i + 1 }));
    setStats(reordered);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    for (const s of stats) {
      if (!s.title?.trim() || !s.value?.trim()) {
        setErrorMessage("All statistics must have both a Title and a Value.");
        return;
      }
    }

    startTransition(async () => {
      const res = await updateAdminHomepageStatsAction({ stats });
      if (!res.success) {
        setErrorMessage(res.error);
        toastError(res.error);
        return;
      }

      success("Homepage statistics updated successfully");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {errorMessage && (
        <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
          {errorMessage}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-xs text-ink-500">
          Control platform metric cards displayed in the statistics banner on the homepage.
        </p>
        <Button type="button" variant="secondary" onClick={addStat} className="h-9 px-3 text-xs">
          <Plus className="size-4" aria-hidden="true" />
          Add Statistic
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {stats.map((stat, index) => (
          <div
            key={stat.id}
            className={`flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 transition-opacity ${
              stat.enabled ? "" : "opacity-60"
            }`}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => moveStat(index, "up")}
                    disabled={index === 0}
                    aria-label="Move stat up"
                    className="flex size-7 items-center justify-center rounded-md border border-gray-200 text-ink-500 hover:bg-gray-50 disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveStat(index, "down")}
                    disabled={index === stats.length - 1}
                    aria-label="Move stat down"
                    className="flex size-7 items-center justify-center rounded-md border border-gray-200 text-ink-500 hover:bg-gray-50 disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
                <span className="text-xs font-bold text-ink-900">
                  Stat #{index + 1}: {stat.title || "Untitled Stat"}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <ToggleField
                  label="Active"
                  checked={stat.enabled}
                  onChange={(val) => updateStat(stat.id, { enabled: val })}
                />
                <button
                  type="button"
                  onClick={() => removeStat(stat.id)}
                  aria-label="Delete stat"
                  className="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <TextField
                label="Statistic Title"
                value={stat.title}
                onChange={(val) => updateStat(stat.id, { title: val })}
                placeholder="e.g. Active Resellers"
                required
              />
              <TextField
                label="Display Value"
                value={stat.value}
                onChange={(val) => updateStat(stat.id, { value: val })}
                placeholder="e.g. 10,000+"
                required
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`stat-icon-${stat.id}`} className="text-xs font-semibold text-ink-800">
                  Icon
                </label>
                <select
                  id={`stat-icon-${stat.id}`}
                  value={stat.iconName || "Users"}
                  onChange={(e) => updateStat(stat.id, { iconName: e.target.value })}
                  className="h-10 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                >
                  {ICON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving Stats…" : "Save Homepage Statistics"}
        </Button>
      </div>
    </form>
  );
}
