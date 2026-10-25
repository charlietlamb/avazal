import type { ProviderSearchState } from "@avazal/schema/chat-search-api";
import { dayOffset } from "@avazal/ui/lib/format-date";
import { chatClock, chatDay, sidebarTime } from "@/chat/chat-time";

const DAY_MS = 86_400_000;
const WEEK_DAYS = 6;

export const searchTime = (at: Date, now: Date, timeZone?: string) => {
  const offset = dayOffset(at, now, timeZone);
  if (offset === 0 || offset === -1) {
    return `${chatDay(at, now, timeZone)} ${chatClock(at, timeZone)}`;
  }
  return now.getTime() - at.getTime() < WEEK_DAYS * DAY_MS
    ? `${sidebarTime(at, now, timeZone)} ${chatClock(at, timeZone)}`
    : sidebarTime(at, now, timeZone);
};

export const resultsLabel = (count: number) =>
  count === 1 ? "1 result" : `${count} results`;

const LOCAL_FIRST = "Recent messages come from Avazal first.";

export const providerNote = (
  state: ProviderSearchState,
  provider: string | null
) => {
  const source = provider ?? "your workspace";
  switch (state) {
    case "searched":
      return `${LOCAL_FIRST} Older ones were fetched from ${source}.`;
    case "unavailable":
      return `Only messages saved in Avazal are shown. Searching ${source} isn't available.`;
    case "busy":
      return `${LOCAL_FIRST} ${provider ?? "Your workspace"} is busy, so older ones may be missing. Try again in a minute.`;
    default:
      return `${LOCAL_FIRST} Older ones are fetched from ${source} when Avazal runs out of matches.`;
  }
};
