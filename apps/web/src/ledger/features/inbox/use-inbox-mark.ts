import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { groupByTier } from "@/ledger/features/inbox/inbox-tier";
import { nextInboxAsk } from "@/ledger/features/inbox/next-inbox-ask";
import { useInboxSearch } from "@/ledger/features/inbox/use-inbox-search";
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
import { refreshInbox } from "@/ledger/queries/live-queries";

type ManualMark = Exclude<InboxMark, { mark: "kept" }>;

const MARKED: Readonly<Record<ManualMark["mark"], string>> = {
  done: "Marked done",
  snoozed: "Snoozed",
  not_mine: "Marked not yours",
  not_ask: "Marked not an ask",
};

export type InboxMarking = Omit<ManualMark, "ask">;

interface Removal {
  readonly group: InboxGroup;
  readonly index: number;
  readonly view: InboxView;
}

type Stage = InboxView["item"]["stage"];

const isAsk = (ask: string) => (view: InboxView) => view.item.ask === ask;

const toastId = (ask: string) => `inbox:${ask}`;

export function useInboxMark(ask: string) {
  const client = useQueryClient();
  const { replaceSelection } = useInboxSearch();
  const listKey = (group: InboxGroup) => inboxListOptions(group).queryKey;
  const shift = (group: InboxGroup, by: number) =>
    group !== "done" &&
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
  const lists = () =>
    INBOX_GROUPS.map((group) => ({
      group,
      views: client.getQueryData(listKey(group)) ?? [],
    }));
  const locate = (ask: string) =>
    lists()
      .map(({ group, views }) => {
        const index = views.findIndex(isAsk(ask));
        return { group, index, view: views[index] };
      })
      .find((found): found is Removal => found.view !== undefined);
  const remove = (ask: string) => {
    const listQueries = { queryKey: inboxKeys.lists() };
    if (client.isFetching(listQueries) > 0) {
      client.cancelQueries(listQueries);
      refreshInbox(client);
    }
    const previousStage = client.getQueryData(inboxItemOptions(ask).queryKey)
      ?.item.stage;
    const next = nextInboxAsk(
      groupByTier(
        lists().flatMap(({ views }) => views),
        Date.now()
      )
        .filter(({ tier }) => tier !== "cleared")
        .flatMap(({ views }) => views.map(({ item }) => item.ask)),
      ask
    );
    const advanced = replaceSelection(ask, next);
    stage(ask, "done");
    const removal = locate(ask);
    if (removal !== undefined) {
      client.setQueryData(listKey(removal.group), (views) =>
        views?.filter((view) => !isAsk(ask)(view))
      );
      shift(removal.group, -1);
    }
    return () => {
      if (removal !== undefined && locate(ask) === undefined) {
        const { group, index, view } = removal;
        client.setQueryData(listKey(group), (views) =>
          views?.toSpliced(index, 0, view)
        );
        shift(group, 1);
      }
      if (previousStage !== undefined) {
        stage(ask, previousStage);
      }
      if (advanced) {
        replaceSelection(next, ask);
      }
    };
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
      if (input.mark === "kept") {
        return;
      }

      const restore = remove(input.ask);
      toast.success({
        id: toastId(input.ask),
        title: MARKED[input.mark],
        action: {
          label: "Undo",
          run: () => {
            restore();
            unmark.mutate(input.ask);
          },
          shortcut: "undo",
        },
      });
      return restore;
    },
    onError: (_error, { ask }, restore) => {
      restore?.();
      toast.error({ id: toastId(ask), title: "Couldn't update it" });
    },
  });
  return (marking: InboxMarking) => mark.mutate({ ...marking, ask });
}
