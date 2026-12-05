import type { EventView } from "@/ledger/api/contract/event";
import type {
  EventsSearchInput,
  TimeRange,
} from "@/ledger/api/contract/pending-operations";
import { DAY_MS, TODAY_MS } from "@/ledger/api/mock/clock";
import { found, type Handlers } from "@/ledger/api/mock/handler";
import type { MockStore } from "@/ledger/api/mock/store";

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const WHITESPACE = /\s+/;

const RANGE_DAYS: Readonly<Record<TimeRange, number>> = {
  today: 0,
  week: 6,
  month: 29,
};

const searchable = (event: EventView) =>
  [
    event.title,
    event.text,
    event.person?.name,
    ...Object.values(event.data ?? {}),
  ]
    .join(" ")
    .toLowerCase();

const matches = (store: MockStore, input: EventsSearchInput) => {
  const since =
    input.range === undefined
      ? undefined
      : new Date(TODAY_MS - RANGE_DAYS[input.range] * DAY_MS).toISOString();
  const sourceIds = new Set(
    store.sources
      .filter((source) => input.sources?.includes(source.kind))
      .map((source) => source.id)
  );
  const people = input.people?.map((id) =>
    id === "me" ? store.viewer.person.id : id
  );
  const words = (input.q ?? "").toLowerCase().split(WHITESPACE).filter(Boolean);
  return (event: EventView) =>
    (since === undefined || event.occurredAt >= since) &&
    (!input.sources?.length || sourceIds.has(event.sourceId)) &&
    (!people?.length ||
      (event.person !== undefined && people.includes(event.person.id))) &&
    words.every((word) => searchable(event).includes(word));
};

export const eventHandlers = {
  "events.search": (store, input) => {
    const limit = Math.min(input.limit ?? DEFAULT_LIMIT, MAX_LIMIT);
    const offset = Number(input.cursor ?? 0);
    const all = store.events.filter(matches(store, input));
    const end = offset + limit;
    return {
      items: all.slice(offset, end),
      nextCursor: end < all.length ? String(end) : null,
    };
  },
  "events.get": (store, { id }) =>
    found(
      "events.get",
      store.events.find((event) => event.id === id),
      id
    ),
} satisfies Partial<Handlers>;
