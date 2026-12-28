type BulkRow = { ok: boolean; error_code?: string | null; warning_code?: string | null };
type BulkResult = {
  results: BulkRow[];
  summary: { total: number; succeeded: number; failed: number };
};

/** Plain reasons for the error codes admin-api returns per row. */
const REASONS: Record<string, string> = {
  day_session_system_protected: "default session",
  catalog_session_default_protected: "default session",
  pos_owned_catalog: "menu is managed in the POS",
  product_referenced_by_option_group: "used as an add-on option",
  product_not_deleted: "not deleted",
  product_not_found: "not found",
  day_session_not_found: "not found",
  catalog_session_not_found: "not found",
  option_group_not_found: "not found",
  not_found: "not found",
};

export function reasonForCode(code: string | null | undefined): string {
  if (!code) return "failed";
  return REASONS[code] ?? code.replaceAll("_", " ");
}

/**
 * One toast line for a bulk call, e.g.
 * "Soft-deleted 3 sessions." or "Hard-deleted 2 of 4 sessions. 2 skipped: default session (2)."
 */
export function describeBulkOutcome(
  verb: string,
  noun: { one: string; many: string },
  result: BulkResult,
): { tone: "success" | "error" | "info"; message: string } {
  const { succeeded, failed, total } = result.summary;
  const word = (n: number) => (n === 1 ? noun.one : noun.many);
  if (failed === 0) {
    const warned = result.results.filter((row) => row.ok && row.warning_code).length;
    const extra =
      warned > 0 && result.results.some((row) => row.warning_code === "category_restored")
        ? ` ${warned} ${warned === 1 ? "category was" : "categories were"} restored too.`
        : "";
    return { tone: "success", message: `${verb} ${succeeded} ${word(succeeded)}.${extra}` };
  }

  const counts = new Map<string, number>();
  for (const row of result.results) {
    if (row.ok) continue;
    const reason = reasonForCode(row.error_code);
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  const reasons = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, n]) => `${reason} (${n})`)
    .join(", ");
  const head =
    succeeded === 0
      ? `Nothing ${verb.toLowerCase()}.`
      : `${verb} ${succeeded} of ${total} ${word(total)}.`;
  return {
    tone: succeeded === 0 ? "error" : "info",
    message: `${head} ${failed} skipped: ${reasons}.`,
  };
}
