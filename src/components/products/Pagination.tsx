import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  className?: string;
}

/**
 * Static pagination control for the mock-data listing page — page numbers
 * are illustrative only and are not wired to real paging logic yet.
 */
export default function Pagination({ className = "" }: PaginationProps) {
  const pages = [1, 2, 3];

  return (
    <nav aria-label="Pagination" className={`flex items-center justify-center gap-2 ${className}`}>
      <button
        type="button"
        disabled
        className="flex h-10 items-center gap-1 rounded-lg border border-gray-200 px-3 text-sm font-semibold text-ink-400 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Previous
      </button>

      <ul className="flex items-center gap-1">
        {pages.map((page) => (
          <li key={page}>
            <button
              type="button"
              aria-current={page === 1 ? "page" : undefined}
              className={`flex size-10 items-center justify-center rounded-lg text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                page === 1
                  ? "bg-primary-600 text-white"
                  : "text-ink-700 hover:bg-gray-50"
              }`}
            >
              {page}
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        className="flex h-10 items-center gap-1 rounded-lg border border-gray-200 px-3 text-sm font-semibold text-ink-700 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        Next
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
