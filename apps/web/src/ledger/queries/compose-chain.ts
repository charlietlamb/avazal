import { isPersonActor } from "@avazal/ledger/identity/person-actor";
import type {
  Chain,
  ChainRef,
  ChainSummary,
  ConfirmedLink,
  RefBasis,
} from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";
import {
  accountPerson,
  linkedPerson,
} from "@/ledger/features/log/event-person";
import { type People, personOf } from "@/ledger/queries/compose-inbox";
import { toEventView } from "@/ledger/queries/to-event-view";

type WorkSummary = ServerOutput<"work.list">["items"][number];
type Work = ServerOutput<"work.get">;
type WorkLink = Work["links"][number];

export const isSourceKind = (kind: string): kind is SourceKind =>
  (SOURCE_KINDS as readonly string[]).includes(kind);

export const subjectKind = (subject: string) => {
  const prefix = subject.split(":")[0] ?? "";
  return isSourceKind(prefix) ? prefix : undefined;
};

const basisOf = (tier: WorkLink["tier"]): RefBasis =>
  tier === "verified" || tier === "asserted" ? tier : "derived";

const refOf = (link: WorkLink): ChainRef => ({
  from: link.from,
  to: link.to,
  rel: link.rel,
  basis: basisOf(link.tier),
});

export const composeChainSummary = (
  work: WorkSummary,
  people: People
): ChainSummary => ({
  id: work.item.id,
  key: work.key,
  title: work.title,
  state: work.board,
  sources: work.kinds.filter(isSourceKind),
  people: work.people.map((person) => personOf(people, person)),
  lastEventAt: work.item.lastAt,
  ...(work.item.anchor ? { anchor: work.item.anchor } : {}),
  ...(work.linearState ? { linearState: work.linearState } : {}),
  ...(work.status ? { status: work.status } : {}),
  ...(work.url ? { url: work.url } : {}),
});

const chainPerson = (event: EventView) =>
  linkedPerson(event) ??
  (event.actor !== undefined &&
  isPersonActor(
    event.actor,
    typeof event.data?.actorName === "string" ? event.data.actorName : undefined
  )
    ? accountPerson(event.actor, event.data)
    : undefined);

const confirmedLinksOf = (work: Work): ConfirmedLink[] =>
  work.links
    .filter((link) => link.tier === "confirmed")
    .map((link) => ({
      from: link.from,
      to: link.to,
      rel: link.rel,
      ...(link.confidence == null ? {} : { confidence: link.confidence }),
    }));

export const composeChainEvents = (work: Work, people: People) =>
  work.events
    .toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map((event) => toEventView(event, people));

export const composeChain = (work: Work, people: People): Chain => {
  const items = composeChainEvents(work, people);
  return {
    id: work.item.id,
    key: work.key,
    title: work.title,
    state: work.board,
    sources: [
      ...new Set(items.map((event) => event.type.split(".")[0] ?? "")),
    ].filter(isSourceKind),
    people: [
      ...new Map(
        items.flatMap((event) => {
          const person = chainPerson(event);
          return person ? [[person.id, person] as const] : [];
        })
      ).values(),
    ],
    lastEventAt: work.item.lastAt,
    ...(work.item.anchor ? { anchor: work.item.anchor } : {}),
    ...(work.linearState ? { linearState: work.linearState } : {}),
    ...(work.url ? { url: work.url } : {}),
    items,
    refs: work.links.map(refOf),
    confirmedLinks: confirmedLinksOf(work),
    leading: work.leading ?? 1,
    omitted: Math.max(0, work.eventCount - work.events.length),
    waiting: work.waiting.map((row) => ({
      id: row.ask,
      asker: personOf(people, row.asker),
      addressee: personOf(people, row.addressee),
      ...(row.shownAs === undefined ? {} : { shownAs: row.shownAs }),
    })),
  };
};
