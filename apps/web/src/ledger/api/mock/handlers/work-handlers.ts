import type { ChainSummary } from "@/ledger/api/contract/chain";
import type {
  DashboardOperations,
  ServerOutput,
} from "@/ledger/api/contract/server-operations";
import { found, type HandlersOf } from "@/ledger/api/mock/handler";
import type { MockStore } from "@/ledger/api/mock/store";
import { linkOf, wireEvent } from "@/ledger/api/mock/wire-event";

type WorkHandlers = HandlersOf<
  Pick<DashboardOperations, "work.get" | "work.list">
>;

type WorkSummary = ServerOutput<"work.list">["items"][number];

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
  people: chain.people.map((person) => person.id),
});

const chainOf = (store: MockStore, ref: string) =>
  found(
    "work.get",
    store.chains.find(
      (chain) => chain.id === ref || `linear:${chain.key}` === ref
    ),
    ref
  );

export const workHandlers: WorkHandlers = {
  "work.list": (store) => ({
    items: store.chains.map(summaryOf),
    nextCursor: null,
  }),
  "work.get": (store, { ref }) => {
    const chain = chainOf(store, ref);
    const subject = `linear:${chain.key}`;
    const events = store.events.filter(
      (event) =>
        event.subject === subject ||
        event.refs.some((eventRef) => eventRef.to === subject)
    );
    const { item, key, title, board } = summaryOf(chain);
    return {
      asOfSeq: store.events.length,
      item,
      key,
      title,
      board,
      members: [],
      events: events.map(wireEvent),
      eventCount: events.length,
      links: events.flatMap((event) =>
        event.refs
          .filter((eventRef) => eventRef.to === subject)
          .map((eventRef) => linkOf(event, eventRef))
      ),
      suggestions: [],
      pendingJudgements: 0,
      waiting: [],
    };
  },
};
