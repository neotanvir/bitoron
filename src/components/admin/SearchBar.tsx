"use client";

import { useState } from "react";
import { Search } from "lucide-react";

interface SearchBarProps {
  placeholder?: string;
  defaultValue?: string;
  className?: string;
}

/**
 * Presentational search input for table toolbars. Holds local state only;
 * wiring it to repository `query({ search })` params is a follow-up (see the
 * admin assumptions in the changelog).
 */
export default function SearchBar({
  placeholder = "Search…",
  defaultValue = "",
  className = "",
}: SearchBarProps) {
  const [value, setValue] = useState(defaultValue);

  return (
    <div className={`relative ${className}`}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        aria-label="Search"
        className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-64"
      />
    </div>
  );
}
