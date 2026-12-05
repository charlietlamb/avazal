import { Dialog as UiDialog } from "@avazal/ui/components/ui/dialog/dialog";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import type { ComponentProps } from "react";
import { DialogHeader } from "@/ledger/components/dialog/dialog-header";
import { DialogPopup } from "@/ledger/components/dialog/dialog-popup";

function DialogRoot(props: ComponentProps<typeof UiDialog>) {
  return <UiDialog {...props} />;
}

export const Dialog = Object.assign(DialogRoot, {
  Close: BaseDialog.Close,
  Header: DialogHeader,
  Popup: DialogPopup,
  Trigger: BaseDialog.Trigger,
});
