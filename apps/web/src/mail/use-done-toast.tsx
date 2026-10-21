import type { InboxPage } from "@avazal/schema/mail";
import { useQueryClient } from "@tanstack/react-query";
import { ActionToast } from "@/components/mail/action-toast";
import { findThreadRow } from "@/mail/inbox-edits";
import { useMailActions } from "@/mail/mail-actions";
import { INBOX_KEY } from "@/mail/mail-queries";
import { panelToasts } from "@/mail/panel-toasts";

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
    const now = Date.now();
    const undo = () => {
      panelToasts.dismiss(id);
      for (const [key, page] of before) {
        queryClient.setQueryData(key, page);
      }
      act(threadId, "unarchive");
      onUndone();
    };
    act(threadId, "archive");
    panelToasts.show(
      {
        id,
        render: () => (
          <ActionToast
            onUndo={undo}
            subject={row?.subject || "(no subject)"}
            title="Marked done"
          />
        ),
        undo: { run: undo, until: now + DONE_TOAST_MS },
      },
      DONE_TOAST_MS,
      now
    );
  };
}
