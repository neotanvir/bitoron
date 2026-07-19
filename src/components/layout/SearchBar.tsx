import { Search } from "lucide-react";
import { sidebarCategories } from "@/data/navigation";

interface SearchBarProps {
  className?: string;
}

export default function SearchBar({ className = "" }: SearchBarProps) {
  return (
    <form
      role="search"
      aria-label="Search products"
      className={`flex h-11 w-full items-stretch overflow-hidden rounded-full border border-gray-200 bg-white focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-100 ${className}`}
    >
      <label htmlFor="category-select" className="sr-only">
        Category
      </label>
      <select
        id="category-select"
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

      <label htmlFor="site-search" className="sr-only">
        Search for products
      </label>
      <input
        id="site-search"
        type="search"
        name="q"
        placeholder="Search for products..."
        className="min-w-0 flex-1 bg-transparent px-4 text-sm text-ink-800 outline-none placeholder:text-ink-400"
      />

      <button
        type="submit"
        className="flex w-12 shrink-0 items-center justify-center bg-primary-600 text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white"
        aria-label="Search"
      >
        <Search className="size-4" aria-hidden="true" />
      </button>
    </form>
  );
}
