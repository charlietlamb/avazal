import type {
  SenderOverride,
  StoredTab,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { showActionToast } from "@avazal/ui/components/toast/show-action-toast";
import { panelToasts } from "@avazal/ui/lib/panel-toasts";
import { CheckIcon } from "@/components/mail/nav-icons";
import { useMailActions } from "@/mail/mail-actions";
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
    const undo = () => {
      panelToasts.dismiss(id);
      setOverride(thread, previous);
    };
    setOverride(thread, { _tag: "Move", tab });
    showActionToast({
      detail: thread.subject || "(no subject)",
      duration: MOVE_TOAST_MS,
      icon: <CheckIcon />,
      id,
      onUndo: undo,
      title: `Moved to ${TABS[tab].label}`,
    });
  };
}
