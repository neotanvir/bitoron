"use client";

import { useId, useState, type ReactNode } from "react";

interface Tab {
  id: string;
  label: string;
  /** Panel content (rendered server-side and passed in). */
  content: ReactNode;
}

interface ProductTabsProps {
  tabs: Tab[];
  /** Initial active tab id. Defaults to the first tab. */
  defaultTabId?: string;
}

/**
 * Accessible tabbed content for the below-the-fold product detail sections.
 * Implements the WAI-ARIA tabs pattern: `role="tablist"` with `role="tab"` +
 * `aria-controls`, `role="tabpanel"` + `aria-labelledby`, and arrow-key
 * navigation between tabs. On mobile the tab list becomes a horizontal scroll
 * strip (`.no-scrollbar`).
 */
export default function ProductTabs({ tabs, defaultTabId }: ProductTabsProps) {
  const baseId = useId();
  const [activeId, setActiveId] = useState(defaultTabId ?? tabs[0]?.id ?? "");
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === activeId),
  );

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next = (activeIndex + delta + tabs.length) % tabs.length;
    setActiveId(tabs[next].id);
    // Move focus to the newly active tab.
    const tabEl = document.getElementById(`${baseId}-${tabs[next].id}`);
    tabEl?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      <div
        role="tablist"
        aria-label="Product information"
        onKeyDown={onKeyDown}
        className="no-scrollbar flex gap-1 overflow-x-auto rounded-full border border-gray-100 bg-gray-50/60 p-1"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeId;
          const tabId = `${baseId}-${tab.id}`;
          return (
            <button
              key={tab.id}
              id={tabId}
              role="tab"
              type="button"
              aria-selected={isActive}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveId(tab.id)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                isActive
                  ? "bg-white text-primary-600 shadow-sm"
                  : "text-ink-500 hover:text-ink-800"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => {
        const isActive = tab.id === activeId;
        return (
          <div
            key={tab.id}
            id={`${baseId}-panel-${tab.id}`}
            role="tabpanel"
            aria-labelledby={`${baseId}-${tab.id}`}
            hidden={!isActive}
            tabIndex={0}
            className="focus-visible:outline-none"
          >
            {tab.content}
          </div>
        );
      })}
    </div>
  );
}
