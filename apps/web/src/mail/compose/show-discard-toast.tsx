import { showActionToast } from "@avazal/ui/components/toast/show-action-toast";
import { dismissThen } from "@avazal/ui/lib/notifications/panel-toasts";
import { TrashIcon } from "@phosphor-icons/react";

const DISCARD_TOAST_MS = 6000;
const DISCARD_TOAST_ID = "compose-discard";

export const showDiscardToast = (onUndo: () => void) =>
  showActionToast({
    detail: "",
    duration: DISCARD_TOAST_MS,
    icon: <TrashIcon />,
    id: DISCARD_TOAST_ID,
    onUndo: dismissThen(DISCARD_TOAST_ID, onUndo),
    title: "Draft deleted",
  });
