import { tailStart } from "@avazal/ledger/api/services/check-groups";
import { MAX_WORK_EVENTS } from "@avazal/ledger/schema/work-get";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type {
  DashboardOperations,
  ServerOutput,
} from "@/ledger/api/contract/server-operations";
import { found, type HandlersOf } from "@/ledger/api/mock/handler";
import { pageOf } from "@/ledger/api/mock/page";
import type { MockStore } from "@/ledger/api/mock/store";
import { linkOf, wireEvent } from "@/ledger/api/mock/wire-event";

type WorkHandlers = HandlersOf<
  Pick<DashboardOperations, "work.get" | "work.list">
>;

type WorkSummary = ServerOutput<"work.list">["items"][number];

interface MockChain {
  readonly chain: ChainSummary;
  readonly events: readonly EventView[];
}

const summaryOf = (chain: ChainSummary): WorkSummary => ({
  item: {
    id: chain.id,
    state: chain.state === "shipped" ? "merged" : "open",
    anchor: `linear:${chain.key}`,
    openedAt: chain.lastEventAt,
    lastAt: chain.lastEventAt,
  },
  key: chain.key,
  title: chain.title,
  board: chain.state,
  kinds: chain.sources,
  people: chain.people.map(({ id }) =>
    id.startsWith("per_")
      ? { actor: `mock:user:${id}`, person: id }
      : { actor: id }
  ),
  ...(chain.url ? { url: chain.url } : {}),
});

const windowOf = (events: readonly EventView[], skip: number | undefined) => {
  const ordered = events.toSorted((a, b) =>
    a.occurredAt.localeCompare(b.occurredAt)
  );
  if (skip !== undefined) {
    return ordered.slice(skip, skip + MAX_WORK_EVENTS);
  }
  return ordered.length > MAX_WORK_EVENTS
    ? [
        ...ordered.slice(0, 1),
        ...ordered.slice(
          tailStart(ordered, 1, ordered.length - MAX_WORK_EVENTS + 1)
        ),
      ]
    : ordered;
};

const touches = (subject: string) => (event: EventView) =>
  event.subject === subject ||
  event.refs.some((eventRef) => eventRef.to === subject);

const seededChain = (store: MockStore, ref: string): MockChain | undefined => {
  const chain = store.chains.find(
    (entry) => entry.id === ref || `linear:${entry.key}` === ref
  );
  return chain === undefined
    ? undefined
    : { chain, events: store.events.filter(touches(`linear:${chain.key}`)) };
};

const askChain = (store: MockStore, ref: string): MockChain | undefined => {
  const ask = store.asks.find(({ item }) => item.chain?.id === ref);
  const events = ask?.chainEvents ?? [];
  const last = events.at(-1);
  return ask?.item.chain === undefined || last === undefined
    ? undefined
    : {
        chain: {
          ...ask.item.chain,
          state: "in_review",
          sources: ["linear", "slack", "github"],
          people: [],
          lastEventAt: last.occurredAt,
        },
        events,
      };
};

export const workHandlers: WorkHandlers = {
  "work.list": (store, { board, person, from, q, cursor, limit }) =>
    pageOf(
      store.chains
        .filter(
          (chain) =>
            (board === undefined || chain.state === board) &&
            (!q?.trim() ||
              `${chain.key} ${chain.title}`
                .toLowerCase()
                .includes(q.trim().toLowerCase())) &&
            (person === undefined ||
              chain.people.some((member) => member.id === person)) &&
            (from === undefined ||
              Date.parse(chain.lastEventAt) >= Date.parse(from))
        )
        .map(summaryOf),
      cursor,
      limit
    ),
  "work.get": (store, { ref, skip }) => {
    const { chain, events } = found(
      "work.get",
      seededChain(store, ref) ?? askChain(store, ref),
      ref
    );
    const subject = `linear:${chain.key}`;
    const { item, key, title, board, url } = summaryOf(chain);
    return {
      asOfSeq: store.events.length,
      item,
      key,
      title,
      board,
      ...(url ? { url } : {}),
      members: [],
      events: windowOf(events, skip).map(wireEvent),
      eventCount: events.length,
      links: events.flatMap((event) =>
        event.refs
          .filter((eventRef) => eventRef.to === subject)
          .map((eventRef) => linkOf(event, eventRef))
      ),
      suggestions: [],
      pendingJudgements: 0,
      waiting: store.waiting.get(chain.key) ?? [],
    };
  },
};
