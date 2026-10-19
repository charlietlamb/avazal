import type { InboxPage } from "@avazal/schema/mail";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { findThreadRow, withoutThread } from "@/mail/inbox-edits";
import { archiveThread } from "@/mail/mail-api";
import { INBOX_KEY, refreshMail } from "@/mail/mail-queries";

export function useArchive() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: archiveThread,
    onMutate: async (threadId: string) => {
      await queryClient.cancelQueries({ queryKey: INBOX_KEY });
      const previous = queryClient.getQueriesData<InboxPage>({
        queryKey: INBOX_KEY,
      });
      const row = findThreadRow(
        previous.map(([, page]) => page),
        threadId
      );
      if (row) {
        queryClient.setQueriesData<InboxPage>(
          { queryKey: INBOX_KEY },
          (page) => page && withoutThread(page, row)
        );
      }
      return { previous };
    },
    onError: (_error, _threadId, context) => {
      for (const [key, page] of context?.previous ?? []) {
        queryClient.setQueryData(key, page);
      }
    },
    onSettled: () => refreshMail(queryClient),
  });
  return {
    archive: (threadId: string) => mutation.mutate(threadId),
    failed: mutation.isError,
  };
}
