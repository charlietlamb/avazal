import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { applyLinkDecision } from "@/ledger/features/suggestions/link-decision-cache";
import {
  decideLinks,
  type LinkDecision,
  type LinkPair,
  suggestionKeys,
} from "@/ledger/queries/suggestion-queries";

const toastId = (links: readonly LinkPair[]) =>
  `link-decision:${links.map(({ from, to }) => `${from}>${to}`).join(",")}`;
const CHAIN_SETTLE_MS = 2000;

export interface LinkChoice {
  readonly decision: LinkDecision;
  readonly links: readonly LinkPair[];
  readonly restore: LinkDecision;
  readonly title: string;
}

const settled = () =>
  new Promise((resolve) => setTimeout(resolve, CHAIN_SETTLE_MS));

export function useLinkDecision() {
  const client = useQueryClient();
  const invalidate = () => client.invalidateQueries({ queryKey: ["ledger"] });
  const refresh = () => {
    settled().then(invalidate);
    return invalidate();
  };
  const failed = (links: readonly LinkPair[]) =>
    toast.error({ id: toastId(links), title: "Couldn’t save that" });
  const undo = async (links: readonly LinkPair[], restore: LinkDecision) => {
    const rollback = await applyLinkDecision(client, links, restore);
    return decideLinks(links, restore).then(refresh, () => {
      rollback();
      failed(links);
    });
  };
  const decide = useMutation({
    mutationKey: [...suggestionKeys, "decide"],
    mutationFn: ({ links, decision }: LinkChoice) =>
      decideLinks(links, decision),
    onMutate: ({ links, decision }) =>
      applyLinkDecision(client, links, decision),
    onError: (_error, { links }, rollback) => {
      rollback?.();
      failed(links);
    },
    onSuccess: (_data, { links, restore, title }) =>
      toast.success({
        id: toastId(links),
        title,
        action: {
          label: "Undo",
          run: () => undo(links, restore),
          shortcut: "undo",
        },
      }),
    onSettled: refresh,
  });
  return { choose: decide.mutate, pending: decide.isPending };
}
