import { Dialog, DialogContent } from "@avazal/ui/components/ui/dialog";
import {
  DIALOG_FRAME,
  DIALOG_FRAME_WIDTH,
  type DialogFrameWidth,
} from "@avazal/ui/lib/dialog-frame-styles";
import { closeOnDismiss } from "@avazal/ui/lib/dismiss";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function DialogFrameRoot({
  className,
  onClose,
  open,
  width,
  ...props
}: Omit<ComponentProps<typeof DialogContent>, "showCloseButton"> & {
  readonly onClose: () => void;
  readonly open: boolean;
  readonly width: DialogFrameWidth;
}) {
  return (
    <Dialog onOpenChange={closeOnDismiss(onClose)} open={open}>
      <DialogContent
        className={cn(DIALOG_FRAME.root, DIALOG_FRAME_WIDTH[width], className)}
        showCloseButton={false}
        {...props}
      />
    </Dialog>
  );
}
