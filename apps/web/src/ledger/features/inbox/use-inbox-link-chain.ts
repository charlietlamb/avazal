import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import type { SourceKind } from "@/ledger/api/contract/source";
import { anchorKind } from "@/ledger/features/chains/chain-anchor";
import { chainsOptions } from "@/ledger/queries/chain-queries";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";
import { inboxKeys } from "@/ledger/queries/inbox-queries";
import { decideLinkMutation } from "@/ledger/queries/suggestion-queries";

const LINK_TOAST = "inbox-link";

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
  const client = useQueryClient();
  const { data } = useQuery(chainsOptions());
  const decide = useMutation({
    ...decideLinkMutation(),
    onError: () => toast.error({ id: LINK_TOAST, title: "Couldn’t link it" }),
    onSuccess: () => client.invalidateQueries({ queryKey: inboxKeys.all }),
  });
  const { subject } = view;
  const chains = (data?.items ?? []).flatMap(linkable(view.item.chain?.id));
  const link =
    subject === undefined
      ? undefined
      : (chain: LinkableChain) =>
          decide.mutate(
            {
              from: subject,
              to: chain.anchor,
              rel: "discusses",
              decision: "confirm",
            },
            {
              onSuccess: () =>
                toast.success({
                  id: LINK_TOAST,
                  title: `Linked to ${chain.key}`,
                }),
            }
          );
  return { chains, link };
}
