import { toast } from "@avazal/ui/components/toast/show-toast";
import { TrashIcon } from "@phosphor-icons/react";

export const showDiscardToast = (onUndo: () => void) =>
  toast.success({
    action: { label: "Undo", run: onUndo, shortcut: "undo" },
    icon: <TrashIcon />,
    id: "compose-discard",
    title: "Draft deleted",
  });
