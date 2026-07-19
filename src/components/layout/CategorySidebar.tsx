import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { sidebarCategories } from "@/data/navigation";

interface CategorySidebarProps {
  className?: string;
}

export default function CategorySidebar({ className = "" }: CategorySidebarProps) {
  return (
    <nav
      aria-label="Shop by category"
      className={`rounded-2xl border border-gray-100 bg-white p-3 shadow-sm ${className}`}
    >
      <ul>
        {sidebarCategories.map((category) => (
          <li key={category.name}>
            <Link
              href={category.href}
              className="group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-ink-700 transition-colors hover:bg-primary-50 hover:text-primary-600"
            >
              <span className="flex items-center gap-3">
                <category.icon
                  className="size-4 text-ink-400 transition-colors group-hover:text-primary-500"
                  aria-hidden="true"
                />
                {category.name}
              </span>
              <ChevronRight
                className="size-4 text-ink-400 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:text-primary-500 group-hover:opacity-100"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
