import { Dialog, DialogContent } from "@avazal/ui/components/ui/dialog/dialog";
import {
  DIALOG_FRAME,
  DIALOG_FRAME_WIDTH,
  type DialogFrameWidth,
} from "@avazal/ui/lib/styles/overlays/dialog-frame-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function DialogFrameRoot({
  className,
  disablePointerDismissal,
  onClose,
  open,
  pending = false,
  width,
  ...props
}: Omit<ComponentProps<typeof DialogContent>, "showCloseButton"> & {
  readonly disablePointerDismissal?: boolean;
  readonly onClose: () => void;
  readonly open?: boolean;
  readonly pending?: boolean;
  readonly width: DialogFrameWidth;
}) {
  return (
    <Dialog
      disablePointerDismissal={disablePointerDismissal}
      onOpenChange={(next, event) => {
        if (!next && pending) {
          event.cancel();
        } else if (!next) {
          onClose();
        }
      }}
      open={open}
    >
      <DialogContent
        className={cn(DIALOG_FRAME.root, DIALOG_FRAME_WIDTH[width], className)}
        showCloseButton={false}
        {...props}
      />
    </Dialog>
  );
}
