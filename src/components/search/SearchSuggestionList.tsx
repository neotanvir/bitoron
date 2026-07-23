"use client";

import type { MouseEvent, ReactNode } from "react";
import { Clock, Search, TrendingUp, X } from "lucide-react";
import ProductImage from "@/components/ui/ProductImage";
import HighlightedText from "@/components/search/HighlightedText";
import { formatTaka } from "@/lib/format";
import type { Suggestion } from "@/components/search/useSearchBox";

interface SearchSuggestionListProps {
  listboxId: string;
  optionIdPrefix: string;
  suggestions: Suggestion[];
  activeIndex: number;
  query: string;
  isLoading: boolean;
  hasRecent: boolean;
  onSelect: (suggestion: Suggestion) => void;
  onHover: (index: number) => void;
  onRemoveRecent: (term: string) => void;
  onClearRecent: () => void;
}

function GroupLabel({ children }: { children: ReactNode }) {
  return (
    <li
      role="presentation"
      className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-ink-400"
    >
      {children}
    </li>
  );
}

/**
 * Presentational listbox of search suggestions (typed-query row, product
 * matches, recent, and popular terms). All navigation state is owned by
 * `useSearchBox`; this component only renders and forwards events.
 */
export default function SearchSuggestionList({
  listboxId,
  optionIdPrefix,
  suggestions,
  activeIndex,
  query,
  isLoading,
  hasRecent,
  onSelect,
  onHover,
  onRemoveRecent,
  onClearRecent,
}: SearchSuggestionListProps) {
  const hasQuery = query.trim().length > 0;

  if (suggestions.length === 0) {
    return (
      <div
        id={listboxId}
        role="listbox"
        aria-label="Search suggestions"
        className="px-3 py-6 text-center text-sm text-ink-500"
      >
        {hasQuery
          ? isLoading
            ? "Searching…"
            : `No matches for “${query.trim()}”. Press Enter to search anyway.`
          : "Start typing to search products."}
      </div>
    );
  }

  let lastKind: Suggestion["kind"] | null = null;

  return (
    <ul
      id={listboxId}
      role="listbox"
      aria-label="Search suggestions"
      className="max-h-[70vh] overflow-y-auto py-1"
    >
      {suggestions.map((suggestion, index) => {
        const active = index === activeIndex;
        const optionId = `${optionIdPrefix}-${index}`;
        const showGroupLabel = suggestion.kind !== lastKind;
        lastKind = suggestion.kind;

        const rowClass = `flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${
          active ? "bg-primary-50 text-ink-900" : "text-ink-700"
        }`;

        // `onMouseDown` preventDefault keeps focus on the input so the dropdown
        // does not blur-close before the click is handled.
        const rowHandlers = {
          onMouseDown: (event: MouseEvent) => event.preventDefault(),
          onClick: () => onSelect(suggestion),
          onMouseEnter: () => onHover(index),
        };

        if (suggestion.kind === "query") {
          return (
            <li
              key={suggestion.id}
              id={optionId}
              role="option"
              aria-selected={active}
              className={rowClass}
              {...rowHandlers}
            >
              <Search className="size-4 shrink-0 text-ink-400" aria-hidden="true" />
              <span className="truncate">
                Search for{" "}
                <span className="font-semibold text-ink-900">“{suggestion.term}”</span>
              </span>
            </li>
          );
        }

        if (suggestion.kind === "product") {
          const { product } = suggestion.result;
          return (
            <li key={suggestion.id} role="presentation">
              {showGroupLabel && <GroupLabel>Products</GroupLabel>}
              <div
                id={optionId}
                role="option"
                aria-selected={active}
                aria-label={`${product.name}, ${formatTaka(product.price)}`}
                className={rowClass}
                {...rowHandlers}
              >
                <ProductImage
                  src={product.images[0]}
                  alt=""
                  className="size-10 shrink-0 overflow-hidden rounded-md"
                />
                <span className="min-w-0 flex-1">
                  <HighlightedText
                    text={product.name}
                    query={query}
                    className="block truncate font-medium text-ink-900"
                  />
                  <span className="block truncate text-xs text-ink-400">
                    {product.brand}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-primary-600">
                  {formatTaka(product.price)}
                </span>
              </div>
            </li>
          );
        }

        // recent | popular
        const Icon = suggestion.kind === "recent" ? Clock : TrendingUp;
        return (
          <li key={suggestion.id} role="presentation">
            {showGroupLabel && (
              <GroupLabel>
                <span className="flex items-center justify-between pr-1">
                  {suggestion.kind === "recent" ? "Recent" : "Popular"}
                  {suggestion.kind === "recent" && hasRecent && (
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={onClearRecent}
                      className="text-[11px] font-semibold normal-case text-primary-600 hover:text-primary-700"
                    >
                      Clear
                    </button>
                  )}
                </span>
              </GroupLabel>
            )}
            <div
              id={optionId}
              role="option"
              aria-selected={active}
              className={rowClass}
              {...rowHandlers}
            >
              <Icon className="size-4 shrink-0 text-ink-400" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{suggestion.term}</span>
              {suggestion.kind === "recent" && (
                <button
                  type="button"
                  aria-label={`Remove ${suggestion.term} from recent searches`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => {
                    event.stopPropagation();
                    onRemoveRecent(suggestion.term);
                  }}
                  className="flex size-6 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-gray-100 hover:text-ink-700"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
