import { sameDayIn } from "@avazal/ui/lib/time/format-date";

const DAY_MS = 86_400_000;

const SEARCH_DAYS = ["Today", "Yesterday", "Earlier"] as const;
type SearchDay = (typeof SEARCH_DAYS)[number];

const dayOf = (at: Date, now: Date): SearchDay => {
  if (sameDayIn(at, now)) {
    return "Today";
  }
  return sameDayIn(at, new Date(now.getTime() - DAY_MS))
    ? "Yesterday"
    : "Earlier";
};

export const searchDays = <Item>(
  items: readonly Item[],
  atOf: (item: Item) => Date,
  now: Date
) =>
  SEARCH_DAYS.map((label) => ({
    label,
    items: items.filter((item) => dayOf(atOf(item), now) === label),
  })).filter((day) => day.items.length > 0);
