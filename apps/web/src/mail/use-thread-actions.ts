import type { InboxPage } from "@avazal/schema/mail";
import type { ThreadAction } from "@avazal/schema/mail-ai";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  alreadyApplied,
  detailAfter,
  findThreadRow,
  PAGE_EDITS,
} from "@/mail/inbox-edits";
import { actOnThread } from "@/mail/mail-api";
import { INBOX_KEY, refreshMail, threadQuery } from "@/mail/mail-queries";

interface ThreadActionInput {
  readonly action: ThreadAction;
  readonly threadId: string;
}

const inboxPages = (queryClient: QueryClient) =>
  queryClient.getQueriesData<InboxPage>({ queryKey: INBOX_KEY });

const cachedRow = (queryClient: QueryClient, threadId: string) =>
  findThreadRow(
    inboxPages(queryClient).map(([, page]) => page),
    threadId
  ) ??
  queryClient.getQueryData(threadQuery(threadId).queryKey)?.thread ??
  null;

export function useThreadActions() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: actOnThread,
    onMutate: async ({ threadId, action }: ThreadActionInput) => {
      const detailKey = threadQuery(threadId).queryKey;
      await Promise.all([
        queryClient.cancelQueries({ queryKey: INBOX_KEY }),
        queryClient.cancelQueries({ queryKey: detailKey, exact: true }),
      ]);
      const pages = inboxPages(queryClient);
      const detail = queryClient.getQueryData(detailKey);
      const row = cachedRow(queryClient, threadId);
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
    onError: (_error, _input, context) => {
      for (const [key, page] of context?.pages ?? []) {
        queryClient.setQueryData(key, page);
      }
      if (context?.detail) {
        queryClient.setQueryData(context.detailKey, context.detail);
      }
    },
    onSettled: () => refreshMail(queryClient),
  });

  return (threadId: string, action: ThreadAction) => {
    if (!alreadyApplied(action, cachedRow(queryClient, threadId))) {
      mutation.mutate({ threadId, action });
    }
  };
}
