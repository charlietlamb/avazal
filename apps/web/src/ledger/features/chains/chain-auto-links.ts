import type { AutoLink, Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { SourceKind } from "@/ledger/api/contract/source";
import { eventTitle } from "@/ledger/features/event/event-title";
import { messageSegments } from "@/ledger/features/timeline/message-segments";
import { eventSource } from "@/ledger/features/timeline/timeline-event-actor";

export interface AutoJoin {
  readonly id: string;
  readonly kind: SourceKind | undefined;
  readonly label: string;
  readonly links: readonly AutoLink[];
  readonly reason: string;
}

const LINE_LIMIT = 90;
const REF_PARTS = /[:/]/;
const STRENGTH = ["implements", "closes", "discusses", "about", "touches"];

const eventOf = (items: readonly EventView[], ref: string) =>
  items.find((event) => event.id === ref) ??
  items.find((event) => event.subject === ref);

const labelOf = (event: EventView | undefined, ref: string) => {
  if (event === undefined) {
    return ref;
  }
  if (eventSource(event) !== "slack") {
    return eventTitle(event);
  }
  const first = event.text?.trim().split("\n")[0];
  const line =
    first === undefined
      ? event.title
      : messageSegments(first)
          .map(({ text }) => text)
          .join("");
  return line.length > LINE_LIMIT ? `${line.slice(0, LINE_LIMIT)}…` : line;
};

const targetOf = (ref: string) => {
  const last = ref.split(REF_PARTS).at(-1) ?? ref;
  return ref.startsWith("github:") ? `#${last}` : last;
};

const rank = (rel: string) => {
  const index = STRENGTH.indexOf(rel);
  return index === -1 ? STRENGTH.length : index;
};

const reasonOf = (links: readonly AutoLink[]) => {
  const strongest = links.toSorted((a, b) => rank(a.rel) - rank(b.rel))[0];
  const targets = [...new Set(links.map((link) => targetOf(link.to)))];
  return `${strongest?.rel.replaceAll("_", " ") ?? ""} ${targets.join(", ")}`;
};

export const joinsOf = (
  chain: Chain,
  joined: readonly AutoLink[]
): AutoJoin[] =>
  [...Map.groupBy(joined, (link) => link.from)].map(([ref, links]) => {
    const from = eventOf(chain.items, ref);
    return {
      id: ref,
      kind: from ? eventSource(from) : undefined,
      label: labelOf(from, ref),
      links,
      reason: reasonOf(links),
    };
  });
