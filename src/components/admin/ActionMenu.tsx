"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";

export interface ActionMenuItem {
  label: string;
  href?: string;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  label?: string;
}

const MENU_WIDTH = 160;
const MENU_MARGIN = 4;

/**
 * Row-level "⋯" dropdown. Items may link or invoke a callback.
 *
 * The panel is rendered into a portal and positioned with `fixed` coordinates
 * derived from the trigger button, instead of being an absolutely-positioned
 * descendant of it. Table rows live inside `DataTable`'s `overflow-x-auto`
 * wrapper — per the CSS overflow spec, setting `overflow-x` to a non-visible
 * value forces the paired `overflow-y` to compute to `auto` as well, so an
 * in-flow absolute dropdown gets clipped/scrolled by that wrapper. Portaling
 * out to `document.body` sidesteps that container entirely.
 */
export default function ActionMenu({ items, label = "Row actions" }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function toggleOpen() {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + MENU_MARGIN,
        left: Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - MENU_MARGIN),
      });
    }
    setOpen((value) => !value);
  }

  useEffect(() => {
    if (!open) return;
    function handlePointer(event: MouseEvent) {
      const target = event.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function handleReposition() {
      setOpen(false);
    }
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    // Any scroll or resize invalidates the captured coordinates — closing is
    // simpler and safer than tracking every scrollable ancestor.
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [open]);

  const itemClass = (danger?: boolean, disabled?: boolean) =>
    `block w-full px-3 py-2 text-left text-sm transition-colors ${
      disabled
        ? "cursor-not-allowed text-ink-300"
        : danger
          ? "text-accent-500 hover:bg-gray-50"
          : "text-ink-700 hover:bg-gray-50"
    }`;

  return (
    <div className="relative inline-block text-left">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleOpen}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={label}
        className="flex size-8 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ position: "fixed", top: coords.top, left: coords.left, width: MENU_WIDTH }}
            className="z-50 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-lg"
          >
            {items.map((item) =>
              item.href && !item.disabled ? (
                <Link
                  key={item.label}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={itemClass(item.danger, item.disabled)}
                >
                  {item.label}
                </Link>
              ) : (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    item.onSelect?.();
                    setOpen(false);
                  }}
                  className={itemClass(item.danger, item.disabled)}
                >
                  {item.label}
                </button>
              ),
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
