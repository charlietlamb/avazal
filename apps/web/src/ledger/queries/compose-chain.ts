import { isPersonActor } from "@avazal/ledger/identity/person-actor";
import type {
  AutoLink,
  Chain,
  ChainRef,
  ChainSummary,
  RefBasis,
} from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { PersonRef } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";
import {
  accountPerson,
  linkedPerson,
} from "@/ledger/features/log/event-person";
import { personOf } from "@/ledger/queries/compose-inbox";
import { toEventView } from "@/ledger/queries/to-event-view";

type Members = ServerOutput<"members.list">;
type WorkSummary = ServerOutput<"work.list">["items"][number];
type Work = ServerOutput<"work.get">;
type WorkLink = Work["links"][number];

export const membersById = (members: Members): ReadonlyMap<string, PersonRef> =>
  new Map(
    members.items.map((member) => [
      member.personId,
      {
        id: member.personId as PersonRef["id"],
        name: member.name,
        ...(member.image ? { image: member.image } : {}),
      },
    ])
  );

export const isSourceKind = (kind: string): kind is SourceKind =>
  (SOURCE_KINDS as readonly string[]).includes(kind);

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
  members: Members
): ChainSummary => {
  const people = membersById(members);
  return {
    id: work.item.id,
    key: work.key,
    title: work.title,
    state: work.board,
    sources: work.kinds.filter(isSourceKind),
    people: work.people.map((person) => personOf(people, person)),
    lastEventAt: work.item.lastAt,
    ...(work.item.anchor ? { anchor: work.item.anchor } : {}),
    ...(work.status ? { status: work.status } : {}),
    ...(work.url ? { url: work.url } : {}),
  };
};

const chainPerson = (event: EventView) =>
  linkedPerson(event) ??
  (event.actor !== undefined &&
  isPersonActor(
    event.actor,
    typeof event.data?.actorName === "string" ? event.data.actorName : undefined
  )
    ? accountPerson(event.actor, event.data)
    : undefined);

const linksOf = (work: Work, tier: WorkLink["tier"]): AutoLink[] =>
  work.links
    .filter((link) => link.tier === tier)
    .map((link) => ({
      from: link.from,
      to: link.to,
      rel: link.rel,
      ...(link.confidence == null ? {} : { confidence: link.confidence }),
    }));

const eventsOf = (work: Work, people: ReadonlyMap<string, PersonRef>) =>
  work.events
    .toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map((event) => toEventView(event, people));

export const composeChainEvents = (work: Work, members: Members) =>
  eventsOf(work, membersById(members));

export const composeChain = (work: Work, members: Members): Chain => {
  const people = membersById(members);
  const items = eventsOf(work, people);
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
    ...(work.url ? { url: work.url } : {}),
    items,
    refs: work.links.map(refOf),
    autoLinks: linksOf(work, "auto"),
    confirmedLinks: linksOf(work, "confirmed"),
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
