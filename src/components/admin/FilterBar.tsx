import type { ReactNode } from "react";

interface FilterBarProps {
  /** Search input slot (left). */
  search?: ReactNode;
  /** Filter controls slot (right). */
  children?: ReactNode;
}

/** Toolbar layout for a table page: search on the left, filters on the right. */
export default function FilterBar({ search, children }: FilterBarProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>{search}</div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

interface FilterSelectProps {
  label: string;
  options: string[];
}

/**
 * Presentational filter dropdown. Like `SearchBar`, it is not yet wired to
 * repository query params — it demonstrates the control in the toolbar.
 */
export function FilterSelect({ label, options }: FilterSelectProps) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-500">
      <span className="hidden sm:inline">{label}</span>
      <select
        aria-label={label}
        defaultValue=""
        className="h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        <option value="">All</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}
