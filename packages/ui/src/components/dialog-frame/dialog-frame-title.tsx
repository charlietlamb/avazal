import { DIALOG_FRAME } from "@avazal/ui/lib/styles/overlays/dialog-frame-styles";
import { cn } from "@avazal/ui/lib/utils";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

export function DialogFrameTitle({
  className,
  ...props
}: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      className={cn(DIALOG_FRAME.title, className)}
      {...props}
    />
  );
}
