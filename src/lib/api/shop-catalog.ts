import { apiFetch } from "@/lib/api";
import {
  mockCatalogSummary,
  mockListCatalogExtras,
  mockMutateCatalogExtras,
  mockRestoreProducts,
} from "@/lib/mock-catalog";
import { isDevelopmentMode } from "@/lib/mock-data";
import type {
  BulkCatalogResult,
  ShopCatalogExtraKind,
  ShopCatalogListResponse,
  ShopCatalogSession,
  ShopCatalogSummary,
  ShopDaySession,
  ShopOptionGroup,
} from "@/types/api";

/** admin-api caps each bulk call at 500 ids. */
const BULK_BATCH = 500;

export function getShopCatalogSummary(shopId: string) {
  if (isDevelopmentMode()) return mockCatalogSummary();
  return apiFetch<ShopCatalogSummary>(`/v2/shops/${shopId}/catalog-summary`);
}

function listExtras<T>(shopId: string, kind: ShopCatalogExtraKind) {
  if (isDevelopmentMode()) return mockListCatalogExtras<T>(kind);
  return apiFetch<ShopCatalogListResponse<T>>(`/v2/shops/${shopId}/${kind}`);
}

export const listShopDaySessions = (shopId: string) =>
  listExtras<ShopDaySession>(shopId, "day-sessions");
export const listShopCatalogSessions = (shopId: string) =>
  listExtras<ShopCatalogSession>(shopId, "catalog-sessions");
export const listShopOptionGroups = (shopId: string) =>
  listExtras<ShopOptionGroup>(shopId, "option-groups");

/** Send ids in batches of 500 and merge the per-row results. */
async function inBatches(
  ids: number[],
  send: (slice: number[]) => Promise<BulkCatalogResult>,
): Promise<BulkCatalogResult> {
  const unique = [...new Set(ids)];
  const merged: BulkCatalogResult = {
    results: [],
    summary: { total: 0, succeeded: 0, failed: 0 },
  };
  for (let offset = 0; offset < unique.length; offset += BULK_BATCH) {
    const part = await send(unique.slice(offset, offset + BULK_BATCH));
    merged.summary.total += part.summary.total;
    merged.summary.succeeded += part.summary.succeeded;
    merged.summary.failed += part.summary.failed;
    for (const row of part.results) {
      merged.results.push({ ...row, index: row.index + offset });
    }
  }
  return merged;
}

/** Soft delete marks the rows inactive; hard delete removes them. */
export function bulkDeleteShopCatalogExtras(
  shopId: string,
  kind: ShopCatalogExtraKind,
  ids: number[],
  hard = false,
) {
  return inBatches(ids, (slice) =>
    isDevelopmentMode()
      ? mockMutateCatalogExtras(kind, slice, hard ? "hard" : "soft")
      : apiFetch<BulkCatalogResult>(`/v2/shops/${shopId}/${kind}/bulk-delete`, {
          method: "POST",
          body: JSON.stringify({ ids: slice, mode: hard ? "hard" : "soft" }),
        }),
  );
}

/** Make soft-deleted (inactive) rows active again. */
export function bulkRestoreShopCatalogExtras(
  shopId: string,
  kind: ShopCatalogExtraKind,
  ids: number[],
) {
  return inBatches(ids, (slice) =>
    isDevelopmentMode()
      ? mockMutateCatalogExtras(kind, slice, "restore")
      : apiFetch<BulkCatalogResult>(`/v2/shops/${shopId}/${kind}/bulk-restore`, {
          method: "POST",
          body: JSON.stringify({ ids: slice }),
        }),
  );
}

/** Restore soft-deleted products (and their soft-deleted category). */
export function bulkRestoreShopProducts(shopId: string, productIds: number[]) {
  return inBatches(productIds, (slice) =>
    isDevelopmentMode()
      ? mockRestoreProducts(slice)
      : apiFetch<BulkCatalogResult>(`/v2/shops/${shopId}/products/bulk-restore`, {
          method: "POST",
          body: JSON.stringify({ product_ids: slice }),
        }),
  );
}
