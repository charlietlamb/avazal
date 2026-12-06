import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InboxView } from "@/ledger/queries/compose-inbox";
import {
  type InboxGroup,
  type InboxMark,
  inboxCountsOptions,
  inboxKeys,
  inboxListOptions,
  type InboxMarked as Marked,
  markMutation,
  unmarkMutation,
} from "@/ledger/queries/inbox-queries";
import { optimistic } from "@/ledger/queries/optimistic";

type MarkKind = InboxMark["mark"];

const MARKED: Readonly<Record<MarkKind, string>> = {
  done: "Marked done",
  snoozed: "Snoozed",
  not_mine: "Marked not yours",
  not_ask: "Marked not an ask",
};

export type InboxMarking = Omit<InboxMark, "ask">;

const groupOf = ({ item }: InboxView): InboxGroup =>
  item.stage === "waiting" ? "waiting" : "needsYou";

export function useInboxMark() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: inboxKeys.all });
  const unmark = useMutation({ ...unmarkMutation(), onSettled: refresh });
  const list = (group: InboxGroup) =>
    optimistic<Marked, InboxView[]>(client, {
      queryKey: inboxListOptions(group).queryKey,
      apply: (views, { input }) =>
        views.map((view) =>
          view.item.ask === input.ask
            ? { ...view, item: { ...view.item, stage: "done" } }
            : view
        ),
    });
  const counts = optimistic<Marked, { needsYou: number; waiting: number }>(
    client,
    {
      queryKey: inboxCountsOptions().queryKey,
      apply: (current, { group }) => ({
        ...current,
        [group]: Math.max(0, current[group] - 1),
      }),
    }
  );
  const mark = useMutation({
    ...markMutation(),
    onMutate: async (marked: Marked) => ({
      list: await list(marked.group).onMutate(marked),
      counts: await counts.onMutate(marked),
      group: marked.group,
    }),
    onError: (_error, { input }, snapshot) => {
      if (snapshot !== undefined) {
        list(snapshot.group).rollback(snapshot.list);
        counts.rollback(snapshot.counts);
      }
      toast.error({ id: `inbox:${input.ask}`, title: "Couldn't update it" });
    },
    onSuccess: (_data, { input }) =>
      toast.success({
        id: `inbox:${input.ask}`,
        title: MARKED[input.mark],
        action: {
          label: "Undo",
          run: () => unmark.mutate(input.ask),
          shortcut: "undo",
        },
      }),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: inboxCountsOptions().queryKey }),
        client.invalidateQueries({
          queryKey: inboxKeys.lists(),
          refetchType: "none",
        }),
      ]),
  });
  return (view: InboxView, marking: InboxMarking) =>
    mark.mutate({
      group: groupOf(view),
      input: { ...marking, ask: view.item.ask },
    });
}
