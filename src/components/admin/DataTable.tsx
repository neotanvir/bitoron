import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";

export interface Column<T> {
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Right-align numeric columns. */
  align?: "left" | "right";
  /** Hide the column below this breakpoint. */
  hideBelow?: "md" | "lg";
  /** Legacy shorthand for `hideBelow: "md"` — hide on small screens. */
  hideOnMobile?: boolean;
  /** Extra classes applied to both the header and body cells (e.g. width control). */
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  /**
   * Min-width class for the `<table>`. Defaults to the 640px floor that
   * enables horizontal scrolling on small screens; pass e.g. "min-w-0" to
   * let the table shrink to the viewport (only sensible when the
   * non-`hideOnMobile` columns fit narrow screens, e.g. Brands).
   */
  tableMinWidthClass?: string;
}

/**
 * Generic, presentational table. Server-renderable (no hooks); cells are
 * arbitrary render functions so pages control formatting. Scrolls horizontally
 * on small screens.
 */
export default function DataTable<T>({
  columns,
  rows,
  getRowId,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  onRowClick,
  tableMinWidthClass = "min-w-[640px]",
}: DataTableProps<T>) {
  if (rows.length === 0) {
    return <EmptyState icon={Inbox} title={emptyTitle} description={emptyDescription} />;
  }

  function handleRowClick(event: React.MouseEvent, row: T) {
    if (!onRowClick) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      target.closest("button, a, input, select, textarea, [role='menuitem'], [data-prevent-row-click]")
    ) {
      return;
    }
    onRowClick(row);
  }

  function cellVisibilityClass(column: Column<T>): string {
    if (column.hideBelow === "lg") return "hidden lg:table-cell";
    if (column.hideBelow === "md" || column.hideOnMobile) return "hidden md:table-cell";
    return "";
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white">
      <table className={`w-full ${tableMinWidthClass} text-sm`}>
        <thead>
          <tr className="border-b border-gray-100 text-left text-xs font-semibold uppercase tracking-wide text-ink-400">
            {columns.map((column, index) => (
              <th
                key={index}
                className={`px-4 py-3 ${column.align === "right" ? "text-right" : ""} ${cellVisibilityClass(column)} ${column.className ?? ""}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {rows.map((row) => (
            <tr
              key={getRowId(row)}
              {...(onRowClick
                ? {
                    onClick: (event: React.MouseEvent) => handleRowClick(event, row),
                    tabIndex: 0,
                    onKeyDown: (event: React.KeyboardEvent) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onRowClick(row);
                      }
                    },
                  }
                : {})}
              className={`transition-colors hover:bg-gray-50/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary-600 focus-visible:bg-gray-50/80 outline-none ${
                onRowClick ? "cursor-pointer" : ""
              }`}
            >
              {columns.map((column, index) => (
                <td
                  key={index}
                  className={`px-4 py-3 text-ink-800 ${
                    column.align === "right" ? "text-right" : ""
                  } ${cellVisibilityClass(column)} ${column.className ?? ""}`}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
