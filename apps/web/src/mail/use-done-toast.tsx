import type { InboxPage } from "@avazal/schema/mail";
import { showActionToast } from "@avazal/ui/components/toast/show-action-toast";
import { panelToasts } from "@avazal/ui/lib/panel-toasts";
import { useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "@/components/mail/nav-icons";
import { findThreadRow } from "@/mail/inbox-edits";
import { useMailActions } from "@/mail/mail-actions";
import { INBOX_KEY } from "@/mail/mail-queries";

const DONE_TOAST_MS = 6000;

export function useDoneToast() {
  const queryClient = useQueryClient();
  const { act } = useMailActions();
  return (threadId: string, onUndone: () => void) => {
    const before = queryClient.getQueriesData<InboxPage>({
      queryKey: INBOX_KEY,
    });
    const row = findThreadRow(
      before.map(([, page]) => page),
      threadId
    );
    const id = `done:${threadId}`;
    const undo = () => {
      panelToasts.dismiss(id);
      for (const [key, page] of before) {
        queryClient.setQueryData(key, page);
      }
      act(threadId, "unarchive");
      onUndone();
    };
    act(threadId, "archive");
    showActionToast({
      detail: row?.subject || "(no subject)",
      duration: DONE_TOAST_MS,
      icon: <CheckIcon />,
      id,
      onUndo: undo,
      title: "Marked done",
    });
  };
}
