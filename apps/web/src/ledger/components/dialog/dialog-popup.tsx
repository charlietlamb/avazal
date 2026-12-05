import { DialogContent } from "@avazal/ui/components/ui/dialog/dialog";
import type { ComponentProps } from "react";

export function DialogPopup(
  props: Omit<ComponentProps<typeof DialogContent>, "look" | "showCloseButton">
) {
  return <DialogContent look="display" {...props} />;
}
