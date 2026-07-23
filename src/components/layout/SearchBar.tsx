import SearchAutocomplete from "@/components/search/SearchAutocomplete";

interface SearchBarProps {
  className?: string;
}

/**
 * Site-header search field. Thin layout wrapper around the reusable
 * `SearchAutocomplete` combobox so header placement stays separate from the
 * search feature itself.
 */
export default function SearchBar({ className = "" }: SearchBarProps) {
  return <SearchAutocomplete className={className} />;
}
