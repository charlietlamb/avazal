import type {
  SearchHas,
  SearchSort,
  SearchType,
} from "@avazal/schema/chat/api/search";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { SearchInput } from "@/chat/api/directory-api";

export const SEARCH_TYPES = [
  "messages",
  "dms",
  "files",
  "people",
  "channels",
  "canvases",
] as const satisfies readonly SearchType[];

export const TYPE_LABEL: Readonly<Record<SearchType, string>> = {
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

export const HAS_OPTIONS = [
  "link",
  "file",
  "reaction",
  "pin",
] as const satisfies readonly SearchHas[];

export const HAS_LABEL: Readonly<Record<SearchHas, string>> = {
  link: "Links",
  file: "Files",
  reaction: "Reactions",
  pin: "Pins",
};

export const SORT_OPTIONS = [
  "relevant",
  "newest",
] as const satisfies readonly SearchSort[];

export const SORT_LABEL: Readonly<Record<SearchSort, string>> = {
  relevant: "Most relevant",
  newest: "Newest",
};

export interface SearchFilters {
  readonly date: DatePreset | null;
  readonly from: ExternalId | null;
  readonly has: SearchHas | null;
  readonly in: ConversationId | null;
  readonly sort: SearchSort;
  readonly threads: boolean;
}

export const NO_FILTERS: SearchFilters = {
  date: null,
  from: null,
  has: null,
  in: null,
  sort: "relevant",
  threads: false,
};

export const isFiltered = (filters: SearchFilters) =>
  filters.date !== null ||
  filters.from !== null ||
  filters.has !== null ||
  filters.in !== null ||
  filters.threads;

export const clearFilters = (filters: SearchFilters): SearchFilters => ({
  ...NO_FILTERS,
  sort: filters.sort,
});

export const chipLabel = (name: string, value: string | null) =>
  value === null ? name : `${name}: ${value}`;

export interface DateRange {
  readonly after: Date;
  readonly before?: Date;
}

const startOfDay = (at: Date, daysBack = 0) =>
  new Date(at.getFullYear(), at.getMonth(), at.getDate() - daysBack);

const monthsBack = (at: Date, months: number) =>
  new Date(at.getFullYear(), at.getMonth() - months, at.getDate());

export const dateRange = (preset: DatePreset, now: Date): DateRange => {
  switch (preset) {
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
  if (workspaceId === null || q === "") {
    return null;
  }
  return {
    workspaceId,
    q,
    type,
    sort: filters.sort,
    threads: filters.threads,
    ...(filters.in === null ? {} : { in: filters.in }),
    ...(filters.from === null ? {} : { from: filters.from }),
    ...(filters.has === null ? {} : { has: filters.has }),
    ...(filters.date === null ? {} : dateRange(filters.date, now)),
  };
};
