import { Dialog as UiDialog } from "@avazal/ui/components/ui/dialog/dialog";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { DialogHeader } from "@/components/dialog/dialog-header";
import { DialogPopup } from "@/components/dialog/dialog-popup";

export const Dialog = Object.assign(UiDialog, {
  Close: BaseDialog.Close,
  Header: DialogHeader,
  Popup: DialogPopup,
  Trigger: BaseDialog.Trigger,
});
