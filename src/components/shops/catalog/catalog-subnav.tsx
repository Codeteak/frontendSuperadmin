"use client";

import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type CatalogSubnavItem<K extends string> = {
  key: K;
  label: string;
  icon: LucideIcon;
  /** Total shown in the pill; undefined while loading. */
  count?: number;
  /** Soft-deleted / inactive rows, shown as a small amber marker. */
  deleted?: number;
};

type CatalogSubnavProps<K extends string> = {
  items: CatalogSubnavItem<K>[];
  value: K;
  onChange: (key: K) => void;
};

/**
 * Second-level navigation inside the Products tab. A segmented control, so it
 * reads as a switch between related lists, not as another row of page tabs.
 */
export function CatalogSubnav<K extends string>({ items, value, onChange }: CatalogSubnavProps<K>) {
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1">
      <div
        role="tablist"
        aria-label="Catalog sections"
        className="inline-flex min-w-max items-center gap-1 rounded-xl border bg-muted/40 p-1"
      >
        {items.map((item) => {
          const active = item.key === value;
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors",
                "focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
                active
                  ? "bg-background font-medium text-foreground shadow-sm ring-1 ring-border"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span>{item.label}</span>
              {item.count !== undefined ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[11px] leading-4 tabular-nums",
                    active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  {item.count}
                </span>
              ) : null}
              {item.deleted ? (
                <span
                  className="size-1.5 rounded-full bg-amber-500"
                  title={`${item.deleted} soft-deleted`}
                  aria-label={`${item.deleted} soft-deleted`}
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type FilterChip<K extends string> = { key: K; label: string; count?: number };

/** Small filter chips (All / Active / Soft-deleted) used by every catalog list. */
export function CatalogFilterChips<K extends string>({
  chips,
  value,
  onChange,
  label,
}: {
  chips: FilterChip<K>[];
  value: K;
  onChange: (key: K) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex items-center gap-1">
      {chips.map((chip) => {
        const active = chip.key === value;
        return (
          <button
            key={chip.key}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(chip.key)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors",
              active
                ? "border-primary/30 bg-primary/10 font-medium text-primary"
                : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {chip.label}
            {chip.count !== undefined ? (
              <span className="tabular-nums opacity-80">{chip.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
