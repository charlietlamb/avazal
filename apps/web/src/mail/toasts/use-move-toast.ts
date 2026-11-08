import type {
  SenderOverride,
  StoredTab,
  ThreadRow,
} from "@avazal/schema/mail/ai";
import { TABS } from "@/mail/inbox/tabs";
import { useMailActions } from "@/mail/threads/mail-actions";
import { showUndoToast } from "@/mail/toasts/show-undo-toast";

export function useMoveToast() {
  const { setOverride } = useMailActions();
  return (
    thread: ThreadRow,
    previous: SenderOverride | null,
    tab: StoredTab
  ) => {
    setOverride(thread, { _tag: "Move", tab });
    showUndoToast({
      id: `move:${thread.id}`,
      onUndo: () => setOverride(thread, previous),
      subject: thread.subject,
      title: `Moved to ${TABS[tab].label}`,
    });
  };
}
