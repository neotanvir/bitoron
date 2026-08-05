"use client";

import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  removeRecentSearch,
  searchProvider,
  type SearchResult,
} from "@/lib/search";

const DEBOUNCE_MS = 150;
const RESULT_LIMIT = 6;

/** A single navigable row in the suggestions dropdown. */
export type Suggestion =
  | { kind: "query"; id: string; term: string }
  | { kind: "product"; id: string; result: SearchResult }
  | { kind: "recent"; id: string; term: string }
  | { kind: "popular"; id: string; term: string };

export interface UseSearchBox {
  query: string;
  setQuery: (value: string) => void;
  isOpen: boolean;
  open: () => void;
  close: () => void;
  suggestions: Suggestion[];
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  isLoading: boolean;
  onKeyDown: (event: KeyboardEvent) => void;
  selectSuggestion: (suggestion: Suggestion) => void;
  submitCurrentQuery: () => void;
  removeRecent: (term: string) => void;
  clearRecent: () => void;
}

function buildTargetUrl(term: string): string {
  return `/products?q=${encodeURIComponent(term.trim())}`;
}

export function useSearchBox(initialQuery = ""): UseSearchBox {
  const router = useRouter();

  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [popular, setPopular] = useState<string[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isLoading, setIsLoading] = useState(false);

  const trimmed = query.trim();

  // Load recent (localStorage) + popular (provider) once on mount.
  useEffect(() => {
    setRecent(getRecentSearches());
    let active = true;
    searchProvider
      .getPopularSearches()
      .then((terms) => {
        if (active) setPopular(terms);
      })
      .catch(() => {
        /* popular suggestions are best-effort */
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounce the query.
  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedQuery(query), DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [query]);

  // Run the (async) search whenever the debounced query settles.
  useEffect(() => {
    const term = debouncedQuery.trim();
    if (!term) {
      setResults([]);
      setIsLoading(false);
      return;
    }
    let active = true;
    setIsLoading(true);
    searchProvider
      .search(term, { limit: RESULT_LIMIT })
      .then((next) => {
        if (active) setResults(next);
      })
      .catch(() => {
        if (active) setResults([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  const suggestions = useMemo<Suggestion[]>(() => {
    if (trimmed.length > 0) {
      const list: Suggestion[] = [{ kind: "query", id: "query", term: trimmed }];
      for (const result of results) {
        list.push({ kind: "product", id: `product-${result.product.id}`, result });
      }
      return list;
    }
    const list: Suggestion[] = [];
    for (const term of recent) list.push({ kind: "recent", id: `recent-${term}`, term });
    for (const term of popular) {
      if (recent.some((value) => value.toLowerCase() === term.toLowerCase())) continue;
      list.push({ kind: "popular", id: `popular-${term}`, term });
    }
    return list;
  }, [trimmed, results, recent, popular]);

  // Keep the active row within bounds as the suggestion set changes.
  useEffect(() => {
    setActiveIndex((current) =>
      current >= suggestions.length ? suggestions.length - 1 : current,
    );
  }, [suggestions.length]);

  const open = useCallback(() => {
    setRecent(getRecentSearches());
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    setActiveIndex(-1);
  }, []);

  const navigateToSearch = useCallback(
    (term: string) => {
      const value = term.trim();
      if (!value) return;
      setRecent(addRecentSearch(value));
      setQuery(value);
      close();
      router.push(buildTargetUrl(value));
    },
    [router, close],
  );

  const selectSuggestion = useCallback(
    (suggestion: Suggestion) => {
      switch (suggestion.kind) {
        case "product":
          setRecent(addRecentSearch(suggestion.result.product.name));
          close();
          router.push(`/products/${suggestion.result.product.slug}`);
          return;
        case "query":
          navigateToSearch(suggestion.term);
          return;
        case "recent":
        case "popular":
          navigateToSearch(suggestion.term);
          return;
      }
    },
    [router, close, navigateToSearch],
  );

  const submitCurrentQuery = useCallback(() => {
    if (trimmed) navigateToSearch(trimmed);
  }, [trimmed, navigateToSearch]);

  const removeRecent = useCallback((term: string) => {
    setRecent(removeRecentSearch(term));
  }, []);

  const clearRecent = useCallback(() => {
    clearRecentSearches();
    setRecent([]);
  }, []);

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      switch (event.key) {
        case "ArrowDown":
          if (suggestions.length === 0) return;
          event.preventDefault();
          if (!isOpen) setIsOpen(true);
          setActiveIndex((current) => (current + 1) % suggestions.length);
          return;
        case "ArrowUp":
          if (suggestions.length === 0) return;
          event.preventDefault();
          if (!isOpen) setIsOpen(true);
          setActiveIndex((current) =>
            current <= 0 ? suggestions.length - 1 : current - 1,
          );
          return;
        case "Enter": {
          const active = activeIndex >= 0 ? suggestions[activeIndex] : undefined;
          if (active) {
            event.preventDefault();
            selectSuggestion(active);
          } else {
            submitCurrentQuery();
          }
          return;
        }
        case "Escape":
          if (isOpen) {
            event.preventDefault();
            close();
          }
          return;
        default:
          return;
      }
    },
    [suggestions, isOpen, activeIndex, selectSuggestion, submitCurrentQuery, close],
  );

  return {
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
  };
}
