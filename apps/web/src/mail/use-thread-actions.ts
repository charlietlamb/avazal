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

const inboxPages = (queryClient: QueryClient) =>
  queryClient.getQueriesData<InboxPage>({ queryKey: INBOX_KEY });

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

const lastActionInFlight = (queryClient: QueryClient) =>
  queryClient.isMutating({ mutationKey: THREAD_ACTION_KEY }) <= 1;

export const threadActionMutation = (
  queryClient: QueryClient,
  mutationFn: (input: ThreadActionInput) => Promise<unknown> = actOnThread
) => ({
  mutationKey: THREAD_ACTION_KEY,
  mutationFn,
  onMutate: async ({ threadId, action }: ThreadActionInput) => {
    const detailKey = threadQuery(threadId).queryKey;
    await Promise.all([
      queryClient.cancelQueries({ queryKey: INBOX_KEY }),
      queryClient.cancelQueries({ queryKey: detailKey, exact: true }),
    ]);
    const pages = inboxPages(queryClient);
    const detail = queryClient.getQueryData(detailKey);
    const row = freshestRow(queryClient, threadId);
    if (row) {
      queryClient.setQueriesData<InboxPage>(
        { queryKey: INBOX_KEY },
        (page) => page && PAGE_EDITS[action](page, row)
      );
    }
    if (detail) {
      queryClient.setQueryData(detailKey, detailAfter(detail, action));
    }
    return { pages, detail, detailKey };
  },
  onError: (
    _error: unknown,
    _input: ThreadActionInput,
    context:
      | {
          readonly pages: readonly [
            readonly unknown[],
            InboxPage | undefined,
          ][];
          readonly detail: ThreadDetail | undefined;
          readonly detailKey: readonly unknown[];
        }
      | undefined
  ) => {
    if (!lastActionInFlight(queryClient)) {
      return;
    }
    for (const [key, page] of context?.pages ?? []) {
      queryClient.setQueryData(key, page);
    }
    if (context?.detail) {
      queryClient.setQueryData(context.detailKey, context.detail);
    }
  },
  onSettled: () =>
    lastActionInFlight(queryClient) ? refreshMail(queryClient) : undefined,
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
