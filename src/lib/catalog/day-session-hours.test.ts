import { describe, expect, it } from "vitest";

import { summarizeDaySessionHours } from "./day-session-hours";

const week = (open: string, close: string) =>
  Object.fromEntries(
    ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [{ open, close }]]),
  );

describe("summarizeDaySessionHours", () => {
  it("handles all-day and empty schedules", () => {
    expect(summarizeDaySessionHours(true, null)).toBe("All day");
    expect(summarizeDaySessionHours(false, null)).toBe("No hours set");
    expect(summarizeDaySessionHours(false, { mon: [] })).toBe("No hours set");
  });

  it("collapses the same hours every day", () => {
    expect(summarizeDaySessionHours(false, week("07:00", "11:00"))).toBe("07:00–11:00 daily");
  });

  it("lists the days when only some days are open", () => {
    expect(
      summarizeDaySessionHours(false, {
        fri: [{ open: "23:00", close: "02:00" }],
        sat: [{ open: "23:00", close: "02:00" }],
      }),
    ).toBe("23:00–02:00 · Fri, Sat");
  });

  it("groups consecutive days that differ from the rest", () => {
    const schedule = {
      ...week("12:00", "15:00"),
      fri: [{ open: "13:00", close: "16:00" }],
    };
    expect(summarizeDaySessionHours(false, schedule)).toBe(
      "Mon–Thu 12:00–15:00 · Fri 13:00–16:00 · Sat–Sun 12:00–15:00",
    );
  });

  it("shows split shifts", () => {
    expect(
      summarizeDaySessionHours(false, {
        ...week("12:00", "15:00"),
        mon: [
          { open: "12:00", close: "15:00" },
          { open: "18:00", close: "22:00" },
        ],
      }),
    ).toBe("Mon 12:00–15:00, 18:00–22:00 · Tue–Sun 12:00–15:00");
  });
});
