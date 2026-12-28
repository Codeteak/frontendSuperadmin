import { mockProductCounts, mockRestoreShopProduct } from "@/lib/mock-data";
import type {
  BulkCatalogResult,
  BulkCatalogRowResult,
  ShopCatalogExtraKind,
  ShopCatalogListResponse,
  ShopCatalogSession,
  ShopCatalogSummary,
  ShopDaySession,
  ShopOptionGroup,
} from "@/types/api";

/** In-memory catalog extras for NEXT_PUBLIC_DEVELOPMENT_MODE=true. */

const now = new Date().toISOString();
const week = (open: string, close: string) =>
  Object.fromEntries(
    ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => [day, [{ open, close }]]),
  );

const daySessions: ShopDaySession[] = [
  ["full-day", "Full Day", true, true, null, 24],
  ["breakfast", "Breakfast", true, false, week("07:00", "11:00"), 6],
  ["lunch", "Lunch", true, false, week("12:00", "15:30"), 9],
  ["tea", "Tea", true, false, week("15:30", "17:30"), 0],
  ["dinner", "Dinner", true, false, week("18:00", "23:00"), 11],
  ["late-night", "Late night", false, false, { fri: [{ open: "23:00", close: "02:00" }], sat: [{ open: "23:00", close: "02:00" }] }, 3],
  ["ramadan-iftar", "Ramadan Iftar", false, false, week("18:10", "20:00"), 0],
].map(([key, name, isSystem, isAllDay, schedule, count], index) => ({
  id: 100 + index,
  key: key as string,
  name: name as string,
  name_alt: null,
  description: null,
  is_system: isSystem as boolean,
  is_all_day: isAllDay as boolean,
  is_active: key !== "ramadan-iftar",
  sort_order: index,
  schedule: schedule as ShopDaySession["schedule"],
  product_count: count as number,
  updated_by: isSystem ? "shop" : "super_admin",
  created_at: now,
  updated_at: now,
}));

const catalogSessions: ShopCatalogSession[] = [
  ["todays-special", "Today's Special", true, 4],
  ["weekend-deals", "Weekend deals", false, 7],
  ["new-arrivals", "New arrivals", false, 2],
].map(([key, name, isDefault, count], index) => ({
  id: 200 + index,
  key: key as string,
  name: name as string,
  name_alt: null,
  description: null,
  image_url: null,
  is_default: isDefault as boolean,
  is_active: key !== "new-arrivals",
  sort_order: index,
  product_count: count as number,
  updated_by: "shop",
  created_at: now,
  updated_at: now,
}));

const optionGroups: ShopOptionGroup[] = [
  ["size", "Size", "variant", "single", 1, 1, true, "dart", 3, 12],
  ["extra-toppings", "Extra toppings", "modifier", "multi", 0, 4, false, "manual", 6, 1],
  ["spice-level", "Spice level", "modifier", "single", 0, 1, false, "manual", 3, 2],
  ["drinks-upgrade", "Drinks upgrade", "modifier", "single", 0, 1, false, "saleculator_v2", 0, 0],
].map(([key, name, kind, selection, min, max, required, source, options, targets], index) => ({
  id: 300 + index,
  key: key as string,
  name: name as string,
  name_alt: null,
  kind: kind as string,
  selection_type: selection as string,
  min_select: min as number,
  max_select: max as number,
  required: required as boolean,
  is_active: key !== "spice-level",
  sort_order: index,
  source: source as string,
  option_count: options as number,
  target_count: targets as number,
  updated_by: "shop",
  created_at: now,
  updated_at: now,
}));

type Row = { id: number; is_active: boolean };

function table(kind: ShopCatalogExtraKind): Row[] {
  if (kind === "day-sessions") return daySessions;
  if (kind === "catalog-sessions") return catalogSessions;
  return optionGroups;
}

function protectedCode(kind: ShopCatalogExtraKind, row: Row): string | null {
  if (kind === "day-sessions" && (row as ShopDaySession).is_system) return "day_session_system_protected";
  if (kind === "catalog-sessions" && (row as ShopCatalogSession).is_default) {
    return "catalog_session_default_protected";
  }
  return null;
}

function delay<T>(value: T, ms = 220): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

function toResult(results: BulkCatalogRowResult[]): BulkCatalogResult {
  const succeeded = results.filter((row) => row.ok).length;
  return { results, summary: { total: results.length, succeeded, failed: results.length - succeeded } };
}

function row(index: number, id: number, error?: { code: string; message: string }): BulkCatalogRowResult {
  return {
    index,
    id,
    ok: !error,
    error_code: error?.code ?? null,
    message: error?.message ?? null,
    warning_code: null,
    warning: null,
  };
}

export function mockListCatalogExtras<T>(kind: ShopCatalogExtraKind): Promise<ShopCatalogListResponse<T>> {
  const items = table(kind).map((item) => ({ ...item })) as unknown as T[];
  return delay({ items, total: items.length });
}

export function mockMutateCatalogExtras(
  kind: ShopCatalogExtraKind,
  ids: number[],
  action: "soft" | "hard" | "restore",
): Promise<BulkCatalogResult> {
  const rows = table(kind);
  const results = [...new Set(ids)]
    .sort((a, b) => a - b)
    .map((id, index) => {
      const at = rows.findIndex((item) => item.id === id);
      if (at < 0) return row(index, id, { code: "not_found", message: "Not found" });
      const code = protectedCode(kind, rows[at]!);
      if (code) return row(index, id, { code, message: "Default rows cannot be deleted" });
      if (action === "hard") rows.splice(at, 1);
      else rows[at]!.is_active = action === "restore";
      return row(index, id);
    });
  return delay(toResult(results));
}

export function mockRestoreProducts(ids: number[]): Promise<BulkCatalogResult> {
  const results = [...new Set(ids)]
    .sort((a, b) => a - b)
    .map((id, index) => {
      try {
        mockRestoreShopProduct(id);
        return row(index, id);
      } catch (error) {
        const err = error as { code?: string; message?: string };
        return row(index, id, { code: err.code ?? "product_restore_failed", message: err.message ?? "Failed" });
      }
    });
  return delay(toResult(results));
}

export function mockCatalogSummary(): Promise<ShopCatalogSummary> {
  const tally = (rows: Row[]) => ({
    total: rows.length,
    inactive: rows.filter((item) => !item.is_active).length,
  });
  return delay({
    products: mockProductCounts(),
    day_sessions: tally(daySessions),
    catalog_sessions: tally(catalogSessions),
    option_groups: tally(optionGroups),
  });
}
