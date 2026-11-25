import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { showActionToast } from "@avazal/ui/components/toast/show-action-toast";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { displaySubject } from "@/mail/threads/thread-row-text";

const UNDO_TOAST_MS = 6000;

export const showUndoToast = ({
  id,
  onUndo,
  subject,
  title,
}: {
  readonly id: string;
  readonly onUndo: () => void;
  readonly subject: string | undefined;
  readonly title: string;
}) =>
  showActionToast({
    detail: displaySubject(subject ?? ""),
    duration: UNDO_TOAST_MS,
    icon: <CheckIcon />,
    id,
    onUndo: () => {
      panelToasts.dismiss(id);
      onUndo();
    },
    title,
  });
