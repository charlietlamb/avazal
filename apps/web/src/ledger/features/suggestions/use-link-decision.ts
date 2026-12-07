import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  decideLinks,
  type LinkDecision,
  type LinkPair,
} from "@/ledger/queries/suggestion-queries";

const TOAST_ID = "link-decision";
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
  const refresh = () =>
    settled().then(() => client.invalidateQueries({ queryKey: ["ledger"] }));
  const failed = () =>
    toast.error({ id: TOAST_ID, title: "Couldn’t save that" });
  const undo = (links: readonly LinkPair[], restore: LinkDecision) =>
    decideLinks(links, restore).then(refresh, failed);
  const decide = useMutation({
    mutationFn: ({ links, decision }: LinkChoice) =>
      decideLinks(links, decision),
    onError: failed,
    onSuccess: (_data, { links, restore, title }) =>
      toast.success({
        id: TOAST_ID,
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
