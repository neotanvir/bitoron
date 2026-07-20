import { formatTaka } from "@/lib/format";
import WidgetCard from "@/components/admin/WidgetCard";
import type { RevenueSummary } from "@/lib/admin";

interface RevenueSummaryWidgetProps {
  summary: RevenueSummary;
}

export default function RevenueSummaryWidget({ summary }: RevenueSummaryWidgetProps) {
  const max = Math.max(...summary.points.map((point) => point.amount), 1);

  return (
    <WidgetCard title="Revenue (last 6 months)">
      <p className="text-2xl font-bold text-ink-900">{formatTaka(summary.total)}</p>
      <p className="text-xs font-semibold text-success-600">
        +{summary.changePercent}% vs previous period
      </p>

      <div className="mt-5 flex h-32 items-end gap-2">
        {summary.points.map((point) => (
          <div key={point.label} className="flex flex-1 flex-col items-center gap-1.5">
            <div
              className="w-full rounded-t-md bg-primary-500/80"
              style={{ height: `${(point.amount / max) * 100}%` }}
              title={formatTaka(point.amount)}
            />
            <span className="text-[11px] text-ink-400">{point.label}</span>
          </div>
        ))}
      </div>
    </WidgetCard>
  );
}
