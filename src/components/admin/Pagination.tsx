import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  /** Base path for page links, e.g. "/admin/products". */
  baseHref: string;
}

/**
 * Server-rendered pagination. Prev/Next are real links that set `?page=`, which
 * the page reads and passes to the repository's `pagination`. Renders a plain
 * count when there is only one page.
 */
export default function Pagination({ page, pageSize, total, baseHref }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  const linkClass =
    "flex size-9 items-center justify-center rounded-lg border border-gray-200 text-ink-600 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";
  const disabledClass =
    "flex size-9 items-center justify-center rounded-lg border border-gray-100 text-ink-300";

  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs text-ink-500">
        Showing {start}–{end} of {total}
      </p>

      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Link href={`${baseHref}?page=${page - 1}`} aria-label="Previous page" className={linkClass}>
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <span aria-hidden="true" className={disabledClass}>
              <ChevronLeft className="size-4" />
            </span>
          )}

          <span className="text-sm font-medium text-ink-700">
            Page {page} of {totalPages}
          </span>

          {page < totalPages ? (
            <Link href={`${baseHref}?page=${page + 1}`} aria-label="Next page" className={linkClass}>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <span aria-hidden="true" className={disabledClass}>
              <ChevronRight className="size-4" />
            </span>
          )}
        </div>
      )}
    </div>
  );
}
