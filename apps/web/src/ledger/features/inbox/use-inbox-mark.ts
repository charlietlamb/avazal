import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import type { InboxView } from "@/ledger/queries/compose-inbox";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";
import {
  type InboxGroup,
  type InboxMark,
  inboxCountsOptions,
  inboxItemOptions,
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

const markDone = <T extends InboxView>(view: T): T => ({
  ...view,
  item: { ...view.item, stage: "done" },
});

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
          view.item.ask === input.ask ? markDone(view) : view
        ),
    });
  const detail = (ask: string) =>
    optimistic<Marked, InboxDetailView>(client, {
      queryKey: inboxItemOptions(ask).queryKey,
      apply: markDone,
    });
  const counts = optimistic<Marked, ServerOutput<"inbox.counts">>(client, {
    queryKey: inboxCountsOptions().queryKey,
    apply: (current, { group }) => ({
      ...current,
      [group]: Math.max(0, current[group] - 1),
    }),
  });
  const mark = useMutation({
    ...markMutation(),
    onMutate: async (marked: Marked) => ({
      list: await list(marked.group).onMutate(marked),
      counts: await counts.onMutate(marked),
      detail: await detail(marked.input.ask).onMutate(marked),
      group: marked.group,
    }),
    onError: (_error, { input }, snapshot) => {
      if (snapshot !== undefined) {
        list(snapshot.group).rollback(snapshot.list);
        counts.rollback(snapshot.counts);
        detail(input.ask).rollback(snapshot.detail);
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
