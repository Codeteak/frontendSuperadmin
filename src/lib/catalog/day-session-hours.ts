import type { ShopDaySessionHours } from "@/types/api";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DAY_LABEL: Record<(typeof DAYS)[number], string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};

function windowsText(windows: Array<{ open: string; close: string }>): string {
  return windows.map((w) => `${w.open}–${w.close}`).join(", ");
}

/**
 * Short, human text for a day session's hours, for example
 * "All day", "07:00–11:00 daily", "23:00–02:00 · Fri, Sat",
 * or "Mon–Thu 12:00–15:00 · Fri 13:00–16:00" when days differ.
 */
export function summarizeDaySessionHours(
  isAllDay: boolean,
  schedule: ShopDaySessionHours | null | undefined,
): string {
  if (isAllDay) return "All day";
  if (!schedule) return "No hours set";

  const open = DAYS.filter((day) => (schedule[day] ?? []).length > 0);
  if (open.length === 0) return "No hours set";

  const texts = open.map((day) => windowsText(schedule[day]!));
  const unique = [...new Set(texts)];
  if (unique.length === 1) {
    const when = open.length === 7 ? "daily" : open.map((day) => DAY_LABEL[day]).join(", ");
    return open.length === 7 ? `${unique[0]} ${when}` : `${unique[0]} · ${when}`;
  }

  // Group consecutive days that share the same hours: "Mon–Thu 12:00–15:00".
  const groups: Array<{ from: string; to: string; text: string }> = [];
  for (let i = 0; i < open.length; i += 1) {
    const day = open[i]!;
    const text = texts[i]!;
    const last = groups[groups.length - 1];
    const prevDay = open[i - 1];
    const consecutive =
      prevDay !== undefined && DAYS.indexOf(day) === DAYS.indexOf(prevDay) + 1;
    if (last && last.text === text && consecutive) {
      last.to = DAY_LABEL[day];
    } else {
      groups.push({ from: DAY_LABEL[day], to: DAY_LABEL[day], text });
    }
  }
  return groups
    .map((g) => `${g.from === g.to ? g.from : `${g.from}–${g.to}`} ${g.text}`)
    .join(" · ");
}
