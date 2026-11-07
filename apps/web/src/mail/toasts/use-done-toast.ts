import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { useQueryClient } from "@tanstack/react-query";
import { INBOX_KEY } from "@/mail/data/mail-queries";
import { freshestRow } from "@/mail/threads/cached-thread-row";
import { useMailActions } from "@/mail/threads/mail-actions";
import { showUndoToast } from "@/mail/toasts/show-undo-toast";

export function useDoneToast() {
  const queryClient = useQueryClient();
  const { act } = useMailActions();
  return (threadId: string, onUndone: () => void) => {
    const before = queryClient.getQueriesData<InboxPage>({
      queryKey: INBOX_KEY,
    });
    const row = freshestRow(queryClient, threadId);
    act(threadId, "archive");
    showUndoToast({
      id: `done:${threadId}`,
      onUndo: () => {
        for (const [key, page] of before) {
          queryClient.setQueryData(key, page);
        }
        act(threadId, "unarchive");
        onUndone();
      },
      subject: row?.subject,
      title: "Marked done",
    });
  };
}
