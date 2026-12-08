import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InboxView } from "@/ledger/queries/compose-inbox";
import {
  INBOX_GROUPS,
  type InboxGroup,
  type InboxMark,
  inboxCountsOptions,
  inboxItemOptions,
  inboxKeys,
  inboxListOptions,
  markMutation,
  unmarkMutation,
} from "@/ledger/queries/inbox-queries";

const MARKED: Readonly<Record<InboxMark["mark"], string>> = {
  done: "Marked done",
  snoozed: "Snoozed",
  not_mine: "Marked not yours",
  not_ask: "Marked not an ask",
};

export type InboxMarking = Omit<InboxMark, "ask">;

interface Removal {
  readonly group: InboxGroup;
  readonly index: number;
  readonly view: InboxView;
}

type Stage = InboxView["item"]["stage"];

const isAsk = (ask: string) => (view: InboxView) => view.item.ask === ask;

const toastId = (ask: string) => `inbox:${ask}`;

export function useInboxMark() {
  const client = useQueryClient();
  const listKey = (group: InboxGroup) => inboxListOptions(group).queryKey;
  const shift = (group: InboxGroup, by: number) =>
    client.setQueryData(
      inboxCountsOptions().queryKey,
      (counts) =>
        counts && { ...counts, [group]: Math.max(0, counts[group] + by) }
    );
  const stage = (ask: string, next: Stage) =>
    client.setQueryData(
      inboxItemOptions(ask).queryKey,
      (detail) => detail && { ...detail, item: { ...detail.item, stage: next } }
    );
  const locate = (ask: string) =>
    INBOX_GROUPS.map((group) => {
      const views = client.getQueryData(listKey(group)) ?? [];
      const index = views.findIndex(isAsk(ask));
      return { group, index, view: views[index] };
    }).find((found): found is Removal => found.view !== undefined);
  const remove = (ask: string) => {
    client.cancelQueries({ queryKey: inboxKeys.lists() });
    stage(ask, "done");
    const removal = locate(ask);
    if (removal !== undefined) {
      client.setQueryData(listKey(removal.group), (views) =>
        views?.filter((view) => !isAsk(ask)(view))
      );
      shift(removal.group, -1);
    }
    return removal;
  };
  const restore = (removal: Removal | undefined) => {
    if (removal === undefined || locate(removal.view.item.ask) !== undefined) {
      return;
    }
    const { group, index, view } = removal;
    client.setQueryData(listKey(group), (views) =>
      views?.toSpliced(index, 0, view)
    );
    shift(group, 1);
    stage(view.item.ask, view.item.stage);
  };
  const unmark = useMutation({
    ...unmarkMutation(),
    onError: (_error, ask) => {
      toast.error({ id: toastId(ask), title: "Couldn't undo it" });
      return client.invalidateQueries({ queryKey: inboxKeys.all });
    },
  });
  const mark = useMutation({
    ...markMutation(),
    onMutate: (input: InboxMark) => {
      const removal = remove(input.ask);
      toast.success({
        id: toastId(input.ask),
        title: MARKED[input.mark],
        action: {
          label: "Undo",
          run: () => {
            restore(removal);
            unmark.mutate(input.ask);
          },
          shortcut: "undo",
        },
      });
      return removal;
    },
    onError: (_error, { ask }, removal) => {
      restore(removal);
      toast.error({ id: toastId(ask), title: "Couldn't update it" });
    },
  });
  return (ask: string, marking: InboxMarking) =>
    mark.mutate({ ...marking, ask });
}
