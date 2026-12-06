import type { AutoLink, Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { SourceKind } from "@/ledger/api/contract/source";
import { eventSource } from "@/ledger/features/chains/chain-event-actor";
import { eventTitle } from "@/ledger/features/event/event-title";

export interface AutoJoin {
  readonly id: string;
  readonly kind: SourceKind | undefined;
  readonly label: string;
  readonly link: AutoLink;
  readonly target: string;
}

const LINE_LIMIT = 90;
const REF_PARTS = /[:/]/;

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
  const line = event.text?.trim().split("\n")[0] ?? event.title;
  return line.length > LINE_LIMIT ? `${line.slice(0, LINE_LIMIT)}…` : line;
};

const targetOf = (ref: string) => {
  const last = ref.split(REF_PARTS).at(-1) ?? ref;
  return ref.startsWith("github:") ? `#${last}` : last;
};

export const autoJoins = (chain: Chain): AutoJoin[] =>
  chain.autoLinks.map((link) => {
    const from = eventOf(chain.items, link.from);
    return {
      id: `${link.from}\u0000${link.to}\u0000${link.rel}`,
      kind: from ? eventSource(from) : undefined,
      label: labelOf(from, link.from),
      link,
      target: targetOf(link.to),
    };
  });
