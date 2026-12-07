import { factsOf, refLabel } from "@avazal/ledger/schema/subject-label";
import type { EventView } from "@/ledger/api/contract/event";
import type {
  DashboardOperations,
  ServerInput,
} from "@/ledger/api/contract/server-operations";
import { found, type HandlersOf } from "@/ledger/api/mock/handler";
import { pageOf } from "@/ledger/api/mock/page";
import type { MockStore } from "@/ledger/api/mock/store";

const WHITESPACE = /\s+/;
const DEFAULT_TAIL_LIMIT = 25;

type Filters = Pick<
  ServerInput<"events.search">,
  "actor" | "from" | "person" | "query" | "sourceKind" | "subject" | "to"
>;

type LogHandlers = Pick<
  HandlersOf<DashboardOperations>,
  "events.get" | "events.search" | "events.tail"
>;

const matches = (store: MockStore, filters: Filters) => {
  const kinds = new Map(
    store.sources.map((source) => [source.id, source.kind] as const)
  );
  const people = filters.person?.map((id) =>
    id === "me" ? store.viewer.person.id : id
  );
  const terms = (filters.query ?? "")
    .toLowerCase()
    .split(WHITESPACE)
    .filter(Boolean);
  const from = filters.from ? Date.parse(filters.from) : undefined;
  const to = filters.to ? Date.parse(filters.to) : undefined;
  return (event: EventView) => {
    const occurred = Date.parse(event.occurredAt);
    const kind = kinds.get(event.sourceId);
    const haystack = `${event.title} ${event.text ?? ""}`.toLowerCase();
    return (
      !event.subject.startsWith("delivery:") &&
      (filters.actor === undefined || event.actor === filters.actor) &&
      (filters.subject === undefined || event.subject === filters.subject) &&
      (from === undefined || occurred >= from) &&
      (to === undefined || occurred < to) &&
      (!filters.sourceKind?.length ||
        filters.sourceKind.some((wanted) => wanted === kind)) &&
      (!people?.length ||
        (event.person !== undefined && people.includes(event.person.id))) &&
      terms.every((term) => haystack.includes(term))
    );
  };
};

const wireEvents = (store: MockStore) => {
  const roots = new Map(
    store.events
      .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .map((event) => [event.subject, factsOf(event.data, event.title)])
  );
  return ({ person, refs, suggestions = [], ...event }: EventView) => {
    const labelled = <L extends { from: string; to: string }>(link: L) => ({
      ...link,
      label: refLabel(event, link, roots),
    });
    return {
      ...event,
      logicalId: event.id,
      timeSource: "occurred" as const,
      person: person?.id,
      refs: [
        ...refs.map((ref) =>
          labelled({
            ...ref,
            from: event.subject,
            tier: "verified" as const,
            basis: "mock",
          })
        ),
        ...suggestions.map((link) =>
          labelled({ ...link, tier: "inferred" as const, basis: "mock" })
        ),
      ],
    };
  };
};

const worksOf = (store: MockStore, events: readonly EventView[]) =>
  [...new Map(events.map((event) => [event.subject, event])).values()].flatMap(
    (event) => {
      const chain = store.chains.find(({ key }) =>
        [event.subject, ...event.refs.map((ref) => ref.to)].includes(
          `linear:${key}`
        )
      );
      return chain
        ? [
            {
              subject: event.subject,
              id: chain.id,
              key: chain.key,
              title: chain.title,
              board: chain.state,
            },
          ]
        : [];
    }
  );

const latestSeq = (store: MockStore) =>
  store.events.reduce((latest, event) => Math.max(latest, event.seq), 0);

export const logHandlers: LogHandlers = {
  "events.get": (store, { id }) =>
    wireEvents(store)(
      found(
        "events.get",
        store.events.find((event) => event.id === id),
        id
      )
    ),
  "events.search": (store, { cursor, limit, ...filters }) => {
    const page = pageOf(
      store.events.filter(matches(store, filters)),
      cursor,
      limit
    );
    return {
      items: page.items.map(wireEvents(store)),
      nextCursor: page.nextCursor,
      asOfSeq: latestSeq(store),
      works: worksOf(store, page.items),
    };
  },
  "events.tail": (store, { afterSeq, limit, ...filters }) => {
    const matching = matches(store, filters);
    const items = store.events
      .filter((event) => event.seq > afterSeq && matching(event))
      .toSorted((a, b) => a.seq - b.seq)
      .slice(0, limit ?? DEFAULT_TAIL_LIMIT);
    return {
      items: items.map(wireEvents(store)),
      nextSeq: items.at(-1)?.seq ?? afterSeq,
      ...(items.length > 0 ? { works: worksOf(store, items) } : {}),
    };
  },
};
