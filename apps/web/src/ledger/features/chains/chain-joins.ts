import { subjectLabel } from "@avazal/ledger/schema/subject-label";
import type { Chain, ConfirmedLink } from "@/ledger/api/contract/chain";
import { linkKeyOf } from "@/ledger/features/chains/chain-link-key";
import {
  type ChainLink,
  chainLinks,
} from "@/ledger/features/chains/chain-links";
import { subjectKind } from "@/ledger/queries/compose-chain";

const otherEnd = (anchor: string | undefined, link: ConfirmedLink) =>
  link.from === anchor ? link.to : link.from;

const joinedLink = (
  ref: string,
  confirmed: readonly ConfirmedLink[]
): ChainLink => ({
  id: ref,
  kind: subjectKind(ref),
  label: ref.startsWith("evt_") ? "Linked event" : subjectLabel(ref),
  mono: false,
  confirmed,
});

export const linkedOf = (chain: Chain): ChainLink[] => {
  const keyOf = linkKeyOf(chain.items);
  const keyOfRef = (ref: string) => {
    const event =
      chain.items.find(({ id }) => id === ref) ??
      chain.items.find(({ subject }) => subject === ref);
    return (event && keyOf(event)) ?? ref;
  };
  const joins = Map.groupBy(chain.confirmedLinks, (link) =>
    keyOfRef(otherEnd(chain.anchor, link))
  );
  const links = chainLinks(chain.items);
  const shown = new Set(links.map(({ id }) => id));
  return [
    ...links.map((link) => {
      const confirmed = joins.get(link.id);
      return confirmed ? { ...link, confirmed } : link;
    }),
    ...[...joins]
      .filter(([ref]) => !shown.has(ref))
      .map(([ref, confirmed]) => joinedLink(ref, confirmed)),
  ];
};
