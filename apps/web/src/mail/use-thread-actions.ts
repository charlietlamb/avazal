import type { InboxPage } from "@avazal/schema/mail";
import type {
  ThreadAction,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { optimisticMutation } from "@/data/mutate";
import { alreadyApplied, detailAfter, PAGE_EDITS } from "@/mail/inbox-edits";
import { actOnThread } from "@/mail/mail-api";
import {
  INBOX_KEY,
  refreshMail,
  THREAD_ACTION_KEY,
  threadQuery,
} from "@/mail/mail-queries";
import { threadActionWatch } from "@/mail/thread-action-watch";

interface ThreadActionInput {
  readonly action: ThreadAction;
  readonly threadId: string;
}

interface Sighting {
  readonly row: ThreadRow;
  readonly updatedAt: number;
}

const sightings = (
  queryClient: QueryClient,
  threadId: string
): readonly Sighting[] => {
  const cache = queryClient.getQueryCache();
  const pages = cache.findAll({ queryKey: INBOX_KEY }).flatMap((query) => {
    const row = (query.state.data as InboxPage | undefined)?.threads.find(
      (thread) => thread.id === threadId
    );
    return row ? [{ row, updatedAt: query.state.dataUpdatedAt }] : [];
  });
  const detail = cache.find<ThreadDetail>({
    queryKey: threadQuery(threadId).queryKey,
    exact: true,
  });
  return detail?.state.data
    ? [
        ...pages,
        {
          row: detail.state.data.thread,
          updatedAt: detail.state.dataUpdatedAt,
        },
      ]
    : pages;
};

export const freshestRow = (
  queryClient: QueryClient,
  threadId: string
): ThreadRow | null =>
  sightings(queryClient, threadId).reduce<Sighting | null>(
    (best, sighting) =>
      best === null || sighting.updatedAt >= best.updatedAt ? sighting : best,
    null
  )?.row ?? null;

export const threadActionMutation = (
  queryClient: QueryClient,
  run: (input: ThreadActionInput) => Promise<unknown> = actOnThread
) =>
  optimisticMutation<ThreadActionInput>(queryClient, {
    latestWins: THREAD_ACTION_KEY,
    run,
    scope: ({ threadId }) => [INBOX_KEY, threadQuery(threadId).queryKey],
    patch: ({ threadId, action }) => {
      const row = freshestRow(queryClient, threadId);
      if (row) {
        queryClient.setQueriesData<InboxPage>(
          { queryKey: INBOX_KEY },
          (page) => page && PAGE_EDITS[action](page, row)
        );
      }
      queryClient.setQueryData<ThreadDetail>(
        threadQuery(threadId).queryKey,
        (detail) => detail && detailAfter(detail, action)
      );
    },
    settle: () => refreshMail(queryClient),
  });

export function useThreadActions() {
  const queryClient = useQueryClient();
  const mutation = useMutation(threadActionMutation(queryClient));

  return (threadId: string, action: ThreadAction) => {
    if (!alreadyApplied(action, freshestRow(queryClient, threadId))) {
      threadActionWatch.acted(threadId);
      mutation.mutate({ threadId, action });
    }
  };
}
