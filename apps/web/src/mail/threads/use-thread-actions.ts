import type { ThreadAction, ThreadDetail } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { optimisticMutation } from "@/data/mutate";
import { actOnThread } from "@/mail/api/mail-api";
import {
  INBOX_KEY,
  refreshMail,
  THREAD_ACTION_KEY,
  threadQuery,
} from "@/mail/data/mail-queries";
import {
  alreadyApplied,
  detailAfter,
  PAGE_EDITS,
} from "@/mail/inbox/inbox-edits";
import { freshestRow } from "@/mail/threads/cached-thread-row";
import { threadActionWatch } from "@/mail/threads/thread-action-watch";

interface ThreadActionInput {
  readonly action: ThreadAction;
  readonly threadId: string;
}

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
