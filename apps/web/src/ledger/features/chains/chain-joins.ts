import { subjectLabel } from "@avazal/ledger/schema/subject-label";
import type { Chain, ConfirmedLink } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { SourceKind } from "@/ledger/api/contract/source";
import { eventLine } from "@/ledger/features/event/event-line";
import { eventSource } from "@/ledger/features/timeline/timeline-event-actor";

export interface ChainJoin {
  readonly id: string;
  readonly kind: SourceKind | undefined;
  readonly label: string;
  readonly links: readonly ConfirmedLink[];
  readonly reason: string;
}

const STRENGTH = ["implements", "closes", "discusses", "about", "touches"];

const eventOf = (items: readonly EventView[], ref: string) =>
  items.find((event) => event.id === ref) ??
  items.find((event) => event.subject === ref);

const rank = (rel: string) => {
  const index = STRENGTH.indexOf(rel);
  return index === -1 ? STRENGTH.length : index;
};

const reasonOf = (links: readonly ConfirmedLink[]) => {
  const strongest = links.toSorted((a, b) => rank(a.rel) - rank(b.rel))[0];
  const targets = [...new Set(links.map((link) => subjectLabel(link.to)))];
  return `${strongest?.rel.replaceAll("_", " ") ?? ""} ${targets.join(", ")}`;
};

export const joinsOf = (chain: Chain): ChainJoin[] =>
  [...Map.groupBy(chain.confirmedLinks, (link) => link.from)].map(
    ([ref, links]) => {
      const from = eventOf(chain.items, ref);
      return {
        id: ref,
        kind: from ? eventSource(from) : undefined,
        label: from ? eventLine(from) : "Linked event",
        links,
        reason: reasonOf(links),
      };
    }
  );
