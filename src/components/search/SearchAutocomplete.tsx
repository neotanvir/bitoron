"use client";

import { useEffect, useId, useRef } from "react";
import { Search } from "lucide-react";
import { sidebarCategories } from "@/data/navigation";
import SearchSuggestionList from "@/components/search/SearchSuggestionList";
import { useSearchBox } from "@/components/search/useSearchBox";

interface SearchAutocompleteProps {
  className?: string;
  /** Seeds the input (e.g. from the `q` URL param on the results page). */
  initialQuery?: string;
  placeholder?: string;
  /** Renders the leading "All Categories" select (header layout). Off by default. */
  showCategorySelect?: boolean;
}

/**
 * Accessible combobox search field with a typeahead dropdown: keyword search,
 * fuzzy product matches, recent and popular terms, and full keyboard support.
 * All catalog access goes through `@/lib/search` — this component never imports
 * product data directly.
 */
export default function SearchAutocomplete({
  className = "",
  initialQuery = "",
  placeholder = "Search for products...",
  showCategorySelect = false,
}: SearchAutocompleteProps) {
  const {
    query,
    setQuery,
    isOpen,
    open,
    close,
    suggestions,
    activeIndex,
    setActiveIndex,
    isLoading,
    onKeyDown,
    selectSuggestion,
    submitCurrentQuery,
    removeRecent,
    clearRecent,
  } = useSearchBox(initialQuery);

  const containerRef = useRef<HTMLDivElement>(null);
  const reactId = useId();
  const listboxId = `search-listbox-${reactId}`;
  const optionIdPrefix = `search-option-${reactId}`;
  const inputId = `search-input-${reactId}`;

  const activeDescendant =
    isOpen && activeIndex >= 0 ? `${optionIdPrefix}-${activeIndex}` : undefined;
  const hasRecent = suggestions.some((suggestion) => suggestion.kind === "recent");

  // Close the dropdown when focus/clicks move outside the whole control.
  useEffect(() => {
    if (!isOpen) return;
    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen, close]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form
        role="search"
        aria-label="Search products"
        onSubmit={(event) => {
          event.preventDefault();
          submitCurrentQuery();
        }}
        // Fixed height + opacity-gated transition prevents any CLS from font
        // loading or hydration: the bar reserves its final footprint on first
        // paint and never changes size.
        className="flex h-11 w-full items-stretch overflow-hidden rounded-full border border-gray-200 bg-white transition-[border-color,box-shadow] duration-200 focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-100"
      >
        {showCategorySelect && (
          <>
            <label htmlFor={`${inputId}-category`} className="sr-only">
              Category
            </label>
            <select
              id={`${inputId}-category`}
              className="hidden shrink-0 border-r border-gray-200 bg-gray-50 pl-4 pr-8 text-sm text-ink-600 outline-none sm:block"
              defaultValue=""
            >
              <option value="">All Categories</option>
              {sidebarCategories
                .filter((category) => category.name !== "More Categories")
                .map((category) => (
                  <option key={category.name} value={category.name}>
                    {category.name}
                  </option>
                ))}
            </select>
          </>
        )}

        <label htmlFor={inputId} className="sr-only">
          Search for products
        </label>
        <input
          id={inputId}
          type="text"
          name="q"
          role="combobox"
          autoComplete="off"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-activedescendant={activeDescendant}
          value={query}
          placeholder={placeholder}
          onChange={(event) => {
            setQuery(event.target.value);
            if (!isOpen) open();
          }}
          onFocus={open}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent px-4 text-sm text-ink-800 outline-none placeholder:text-ink-400"
        />

        <button
          type="submit"
          className="flex w-12 shrink-0 items-center justify-center bg-primary-600 text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white"
          aria-label="Search"
        >
          <Search className="size-4" aria-hidden="true" />
        </button>
      </form>

      {isOpen && (
        <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl">
          <SearchSuggestionList
            listboxId={listboxId}
            optionIdPrefix={optionIdPrefix}
            suggestions={suggestions}
            activeIndex={activeIndex}
            query={query}
            isLoading={isLoading}
            hasRecent={hasRecent}
            onSelect={selectSuggestion}
            onHover={setActiveIndex}
            onRemoveRecent={removeRecent}
            onClearRecent={clearRecent}
          />
        </div>
      )}
    </div>
  );
}
