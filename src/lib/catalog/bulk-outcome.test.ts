import { describe, expect, it } from "vitest";

import { describeBulkOutcome, reasonForCode } from "./bulk-outcome";

const noun = { one: "session", many: "sessions" };
const ok = { ok: true };
const fail = (error_code: string) => ({ ok: false, error_code });

describe("describeBulkOutcome", () => {
  it("reports full success", () => {
    expect(
      describeBulkOutcome("Soft-deleted", noun, {
        results: [ok, ok, ok],
        summary: { total: 3, succeeded: 3, failed: 0 },
      }),
    ).toEqual({ tone: "success", message: "Soft-deleted 3 sessions." });
    expect(
      describeBulkOutcome("Restored", noun, {
        results: [ok],
        summary: { total: 1, succeeded: 1, failed: 0 },
      }).message,
    ).toBe("Restored 1 session.");
  });

  it("groups skipped reasons on partial success", () => {
    expect(
      describeBulkOutcome("Hard-deleted", noun, {
        results: [
          ok,
          ok,
          fail("day_session_system_protected"),
          fail("day_session_system_protected"),
          fail("pos_owned_catalog"),
        ],
        summary: { total: 5, succeeded: 2, failed: 3 },
      }),
    ).toEqual({
      tone: "info",
      message:
        "Hard-deleted 2 of 5 sessions. 3 skipped: default session (2), menu is managed in the POS (1).",
    });
  });

  it("is an error when nothing changed", () => {
    expect(
      describeBulkOutcome("Restored", { one: "product", many: "products" }, {
        results: [fail("product_not_deleted")],
        summary: { total: 1, succeeded: 0, failed: 1 },
      }),
    ).toEqual({ tone: "error", message: "Nothing restored. 1 skipped: not deleted (1)." });
  });

  it("mentions restored categories", () => {
    expect(
      describeBulkOutcome("Restored", { one: "product", many: "products" }, {
        results: [{ ok: true, warning_code: "category_restored" }, ok],
        summary: { total: 2, succeeded: 2, failed: 0 },
      }).message,
    ).toBe("Restored 2 products. 1 category was restored too.");
    expect(
      describeBulkOutcome("Restored", { one: "product", many: "products" }, {
        results: [
          { ok: true, warning_code: "category_restored" },
          { ok: true, warning_code: "category_restored" },
        ],
        summary: { total: 2, succeeded: 2, failed: 0 },
      }).message,
    ).toBe("Restored 2 products. 2 categories were restored too.");
  });

  it("falls back to readable codes", () => {
    expect(reasonForCode("some_new_code")).toBe("some new code");
    expect(reasonForCode(null)).toBe("failed");
  });
});
