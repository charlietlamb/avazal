import { DIALOG_FRAME } from "@avazal/ui/lib/styles/overlays/dialog-frame-styles";
import { cn } from "@avazal/ui/lib/utils";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

export function DialogFrameDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      className={cn(DIALOG_FRAME.description, className)}
      {...props}
    />
  );
}
