import type {
  SenderOverride,
  StoredTab,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { ActionToast } from "@/components/mail/action-toast";
import { useMailActions } from "@/mail/mail-actions";
import { panelToasts } from "@/mail/panel-toasts";
import { TABS } from "@/mail/tabs";

const MOVE_TOAST_MS = 6000;

export function useMoveToast() {
  const { setOverride } = useMailActions();
  return (
    thread: ThreadRow,
    previous: SenderOverride | null,
    tab: StoredTab
  ) => {
    const id = `move:${thread.id}`;
    const now = Date.now();
    const undo = () => {
      panelToasts.dismiss(id);
      setOverride(thread, previous);
    };
    setOverride(thread, { _tag: "Move", tab });
    panelToasts.show(
      {
        id,
        render: () => (
          <ActionToast
            onUndo={undo}
            subject={thread.subject || "(no subject)"}
            title={`Moved to ${TABS[tab].label}`}
          />
        ),
        undo: { run: undo, until: now + MOVE_TOAST_MS },
      },
      MOVE_TOAST_MS,
      now
    );
  };
}
