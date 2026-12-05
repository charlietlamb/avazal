import type {
  Chain,
  ChainRef,
  ChainSummary,
  RefBasis,
} from "@/ledger/api/contract/chain";
import type { EventData, EventView } from "@/ledger/api/contract/event";
import type { PersonRef } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";

type Members = ServerOutput<"members.list">;
type WorkSummary = ServerOutput<"work.list">["items"][number];
type Work = ServerOutput<"work.get">;
type WorkEvent = Work["events"][number];
type WorkLink = Work["links"][number];

const peopleOf = (ids: readonly string[], members: Members): PersonRef[] =>
  [...new Set(ids)].flatMap((id) => {
    const member = members.items.find((candidate) => candidate.personId === id);
    return member
      ? [
          {
            id: member.personId as PersonRef["id"],
            name: member.name,
            ...(member.image ? { image: member.image } : {}),
          },
        ]
      : [];
  });

const isSourceKind = (kind: string): kind is SourceKind =>
  (SOURCE_KINDS as readonly string[]).includes(kind);

const basisOf = (tier: WorkLink["tier"]): RefBasis =>
  tier === "verified" || tier === "asserted" ? tier : "derived";

const isPlain = (
  entry: [string, unknown]
): entry is [string, string | number | boolean] =>
  ["string", "number", "boolean"].includes(typeof entry[1]);

const plainData = (data: WorkEvent["data"]): EventData | undefined =>
  data && Object.fromEntries(Object.entries(data).filter(isPlain));

const eventViewOf = (event: WorkEvent, members: Members): EventView => ({
  id: event.id as EventView["id"],
  seq: event.seq,
  organizationId: event.organizationId,
  sourceId: event.sourceId,
  type: event.type,
  subject: event.subject,
  title: event.title,
  occurredAt: event.occurredAt,
  receivedAt: event.receivedAt,
  timeSource: event.timeSource === "occurred" ? "provided" : "received",
  actor: event.actor,
  person: peopleOf(event.person ? [event.person] : [], members).at(0),
  refs: event.refs.map(({ rel, to }) => ({ rel, to })),
  text: event.text,
  url: event.url,
  data: plainData(event.data),
});

const refOf = (link: WorkLink): ChainRef => ({
  from: link.from,
  to: link.to,
  rel: link.rel,
  basis: basisOf(link.tier),
});

export const composeChainSummary = (
  work: WorkSummary,
  members: Members
): ChainSummary => ({
  id: work.item.id,
  key: work.key,
  title: work.title,
  state: work.board,
  sources: work.kinds.filter(isSourceKind),
  people: peopleOf(work.people, members),
  lastEventAt: work.item.lastAt,
});

export const composeChain = (work: Work, members: Members): Chain => {
  const items = work.events
    .toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map((event) => eventViewOf(event, members));
  return {
    id: work.item.id,
    key: work.key,
    title: work.title,
    state: work.board,
    sources: [
      ...new Set(items.map((event) => event.type.split(".")[0] ?? "")),
    ].filter(isSourceKind),
    people: peopleOf(
      items.flatMap((event) => event.person?.id ?? []),
      members
    ),
    lastEventAt: work.item.lastAt,
    items,
    refs: work.links.map(refOf),
    truncated: work.eventCount > work.events.length,
  };
};
