import type {
  SearchCounts,
  SearchSort,
  SearchType,
} from "@avazal/schema/chat/api/search";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { SearchInput } from "@/chat/api/directory-api";
import {
  daySpan,
  daySpanLabel,
  daySpanRange,
  isDaySpan,
} from "@/chat/search/search-dates";

export const SEARCH_TYPES = [
  "all",
  "messages",
  "files",
  "people",
  "channels",
  "canvases",
] as const satisfies readonly SearchType[];

export const TYPE_LABEL: Readonly<Record<SearchType, string>> = {
  all: "All",
  messages: "Messages",
  dms: "DMs",
  files: "Files",
  people: "People",
  channels: "Channels",
  canvases: "Canvases",
};

export const DATE_PRESETS = [
  "today",
  "yesterday",
  "week",
  "month",
  "quarter",
  "year",
] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export const DATE_LABEL: Readonly<Record<DatePreset, string>> = {
  today: "Today",
  yesterday: "Yesterday",
  week: "Last 7 days",
  month: "Last 30 days",
  quarter: "Last 3 months",
  year: "Last 12 months",
};

export const SORT_OPTIONS = [
  "relevant",
  "newest",
] as const satisfies readonly SearchSort[];

export const SORT_LABEL: Readonly<Record<SearchSort, string>> = {
  relevant: "Best match",
  newest: "Newest",
};

export type DateFilter = DatePreset | `${string}..${string}`;

const PRESETS: ReadonlySet<string> = new Set(DATE_PRESETS);

export const isDatePreset = (value: string): value is DatePreset =>
  PRESETS.has(value);

export const isDateFilter = (value: unknown): value is DateFilter =>
  typeof value === "string" && (isDatePreset(value) || isDaySpan(value));

export interface SearchFilters {
  readonly date: DateFilter | null;
  readonly from: ExternalId | null;
  readonly in: ConversationId | null;
  readonly sort: SearchSort;
}

export const NO_FILTERS: SearchFilters = {
  date: null,
  from: null,
  in: null,
  sort: "relevant",
};

export interface DateRange {
  readonly after?: Date;
  readonly before?: Date;
}

export const dateLabel = (date: DateFilter, now: Date) =>
  isDatePreset(date) ? DATE_LABEL[date] : daySpanLabel(daySpan(date), now);

const startOfDay = (at: Date, daysBack = 0) =>
  new Date(at.getFullYear(), at.getMonth(), at.getDate() - daysBack);

const monthsBack = (at: Date, months: number) =>
  new Date(at.getFullYear(), at.getMonth() - months, at.getDate());

export const dateRange = (date: DateFilter, now: Date): DateRange => {
  if (!isDatePreset(date)) {
    return daySpanRange(daySpan(date));
  }
  switch (date) {
    case "today":
      return { after: startOfDay(now) };
    case "yesterday":
      return { after: startOfDay(now, 1), before: startOfDay(now) };
    case "week":
      return { after: startOfDay(now, 6) };
    case "month":
      return { after: startOfDay(now, 29) };
    case "quarter":
      return { after: monthsBack(now, 3) };
    default:
      return { after: monthsBack(now, 12) };
  }
};

export const searchInput = ({
  filters,
  now,
  query,
  type,
  workspaceId,
}: {
  readonly filters: SearchFilters;
  readonly now: Date;
  readonly query: string;
  readonly type: SearchType;
  readonly workspaceId: ChatWorkspaceId | null;
}): SearchInput | null => {
  const q = query.trim();
  const scoped = filters.from !== null || filters.in !== null;
  if (workspaceId === null || (q === "" && !scoped)) {
    return null;
  }
  return {
    workspaceId,
    q,
    type,
    sort: filters.sort,
    ...(filters.in === null ? {} : { in: filters.in }),
    ...(filters.from === null ? {} : { from: filters.from }),
    ...(filters.date === null ? {} : dateRange(filters.date, now)),
  };
};

export const typeCount = (counts: SearchCounts, type: SearchType) =>
  counts[type === "all" ? "messages" : type];
