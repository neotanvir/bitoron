"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, ChevronDown, Menu, X } from "lucide-react";
import Container from "@/components/ui/Container";
import { primaryNavLinks, sidebarCategories } from "@/data/navigation";

export default function NavBar() {
  const pathname = usePathname();
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const categoriesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        categoriesRef.current &&
        !categoriesRef.current.contains(event.target as Node)
      ) {
        setCategoriesOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setCategoriesOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <nav aria-label="Primary" className="border-b border-gray-100 bg-white">
      <Container className="flex h-14 items-center justify-between gap-4">
        <div ref={categoriesRef} className="relative">
          <button
            type="button"
            onClick={() => setCategoriesOpen((open) => !open)}
            aria-haspopup="true"
            aria-expanded={categoriesOpen}
            className="flex h-10 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <LayoutGrid className="size-4" aria-hidden="true" />
            All Categories
            <ChevronDown
              className={`size-4 transition-transform ${categoriesOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>

          {categoriesOpen && (
            <div className="absolute left-0 top-[calc(100%+0.5rem)] z-30 w-72 origin-top-left rounded-xl border border-gray-100 bg-white p-2 shadow-xl">
              <ul role="menu">
                {sidebarCategories.map((category) => (
                  <li key={category.name} role="none">
                    <Link
                      role="menuitem"
                      href={category.href}
                      onClick={() => setCategoriesOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-ink-700 transition-colors hover:bg-primary-50 hover:text-primary-600"
                    >
                      <category.icon className="size-4 text-primary-500" aria-hidden="true" />
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <ul className="hidden items-center gap-7 text-sm font-medium text-ink-600 lg:flex">
          {primaryNavLinks.map((link) => {
            const isActive = link.href === "/" && pathname === "/";
            return (
              <li key={link.label}>
                <Link
                  href={link.href}
                  className={`relative py-1 transition-colors hover:text-primary-600 ${
                    isActive
                      ? "text-primary-600 after:absolute after:-bottom-[1px] after:left-0 after:h-0.5 after:w-full after:rounded-full after:bg-primary-600"
                      : ""
                  }`}
                  aria-current={isActive ? "page" : undefined}
                >
                  {link.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-menu"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          className="flex size-10 items-center justify-center rounded-lg text-ink-700 hover:bg-gray-50 lg:hidden"
        >
          {mobileOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>
      </Container>

      {mobileOpen && (
        <div id="mobile-nav-menu" className="border-t border-gray-100 bg-white lg:hidden">
          <Container className="flex flex-col py-2">
            {primaryNavLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-2.5 text-sm font-medium text-ink-700 hover:bg-primary-50 hover:text-primary-600"
              >
                {link.label}
              </Link>
            ))}
          </Container>
        </div>
      )}
    </nav>
  );
}
