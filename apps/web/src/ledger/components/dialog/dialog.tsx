import {
  DialogClose,
  Dialog as UiDialog,
} from "@avazal/ui/components/ui/dialog/dialog";
import type { ComponentProps } from "react";
import { DialogHeader } from "@/ledger/components/dialog/dialog-header";
import { DialogPopup } from "@/ledger/components/dialog/dialog-popup";

function DialogRoot(props: ComponentProps<typeof UiDialog>) {
  return <UiDialog {...props} />;
}

export const Dialog = Object.assign(DialogRoot, {
  Close: DialogClose,
  Header: DialogHeader,
  Popup: DialogPopup,
});
