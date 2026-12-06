import type { ChainSummary } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type {
  DashboardOperations,
  ServerOutput,
} from "@/ledger/api/contract/server-operations";
import { found, type HandlersOf } from "@/ledger/api/mock/handler";
import type { MockStore } from "@/ledger/api/mock/store";

type WorkHandlers = HandlersOf<
  Pick<DashboardOperations, "work.get" | "work.list">
>;

type WorkSummary = ServerOutput<"work.list">["items"][number];
type WorkEvent = ServerOutput<"work.get">["events"][number];
type WorkLink = ServerOutput<"work.get">["links"][number];

const TIER: Readonly<Record<string, WorkLink["tier"]>> = {
  fixes: "verified",
  contains: "verified",
  mentions: "inferred",
};

const summaryOf = (chain: ChainSummary): WorkSummary => ({
  item: {
    id: chain.id,
    state: chain.state === "shipped" ? "merged" : "open",
    openedAt: chain.lastEventAt,
    lastAt: chain.lastEventAt,
  },
  key: chain.key,
  title: chain.title,
  board: chain.state,
  kinds: chain.sources,
  people: chain.people.map((person) => person.id),
});

const linkOf = (
  event: EventView,
  ref: EventView["refs"][number]
): WorkLink => ({
  from: event.id,
  to: ref.to,
  rel: ref.rel,
  tier: TIER[ref.rel] ?? "asserted",
  basis: ref.rel,
});

const eventOf = (event: EventView): WorkEvent => ({
  id: event.id,
  seq: event.seq,
  organizationId: event.organizationId,
  sourceId: event.sourceId,
  logicalId: event.id,
  type: event.type,
  subject: event.subject,
  title: event.title,
  occurredAt: event.occurredAt,
  receivedAt: event.receivedAt,
  timeSource: "occurred",
  actor: event.actor,
  person: event.person?.id,
  refs: event.refs.map((ref) => linkOf(event, ref)),
  text: event.text,
  url: event.url,
  data: event.data,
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
      events: events.map(eventOf),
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
