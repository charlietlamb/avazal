import { useQuery } from "@tanstack/react-query";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import type { SourceKind } from "@/ledger/api/contract/source";
import { anchorKind } from "@/ledger/features/chains/chain-anchor";
import { useLinkDecision } from "@/ledger/features/suggestions/use-link-decision";
import { chainsOptions } from "@/ledger/queries/chain-queries";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

export interface LinkableChain {
  readonly anchor: string;
  readonly id: string;
  readonly key: string;
  readonly kind: SourceKind | undefined;
  readonly title: string;
}

const linkable =
  (current: string | undefined) =>
  ({ anchor, id, key, sources, title }: ChainSummary): LinkableChain[] =>
    anchor === undefined || id === current
      ? []
      : [{ anchor, id, key, kind: anchorKind(key, sources), title }];

export function useInboxLinkChain(view: InboxDetailView) {
  const { data } = useQuery(chainsOptions());
  const { choose } = useLinkDecision();
  const { subject } = view;
  const chains = (data?.items ?? []).flatMap(linkable(view.item.chain?.id));
  const link =
    subject === undefined
      ? undefined
      : (chain: LinkableChain) =>
          choose({
            decision: "confirm",
            links: [{ from: subject, to: chain.anchor, rel: "discusses" }],
            restore: "undo",
            title: `Linked to ${chain.key}`,
          });
  return { chains, link };
}
