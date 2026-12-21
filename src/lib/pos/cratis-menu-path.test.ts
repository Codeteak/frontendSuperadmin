import { describe, expect, it } from "vitest";

import { CRATIS_DEFAULT_MENU_PATH, parseCratisMenuPath } from "./cratis-menu-path";

const BASE = "https://cratisdxb.com";

describe("parseCratisMenuPath", () => {
  it("accepts a path or the full URL from Cratis", () => {
    const expected = { path: "/cratis_test/pos/" };
    expect(parseCratisMenuPath("/cratis_test/pos/", BASE)).toEqual(expected);
    expect(parseCratisMenuPath("cratis_test/pos", BASE)).toEqual(expected);
    expect(
      parseCratisMenuPath(
        "https://cratisdxb.com/cratis_test/pos/?arg1=menu&account={account}&location={location}",
        BASE,
      ),
    ).toEqual(expected);
  });

  it("uses the default path when empty", () => {
    expect(parseCratisMenuPath("  ", BASE)).toEqual({ path: CRATIS_DEFAULT_MENU_PATH });
  });

  it("rejects another domain and invalid paths", () => {
    for (const value of ["https://other.com/cratis_test/pos/", "/", "/cratis test/pos/", "/../pos/"]) {
      expect(parseCratisMenuPath(value, BASE)).toHaveProperty("error");
    }
  });
});
