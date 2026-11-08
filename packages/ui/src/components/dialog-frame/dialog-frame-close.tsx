import { DIALOG_FRAME } from "@avazal/ui/lib/styles/overlays/dialog-frame-styles";
import { cn } from "@avazal/ui/lib/utils";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

export function DialogFrameClose({
  "aria-label": label = "Close",
  className,
  ...props
}: DialogPrimitive.Close.Props) {
  return (
    <DialogPrimitive.Close
      aria-label={label}
      className={cn(DIALOG_FRAME.close, className)}
      {...props}
    >
      <svg aria-hidden="true" fill="none" viewBox="0 0 16 16">
        <path
          d="m4 4 8 8M12 4l-8 8"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.4"
        />
      </svg>
    </DialogPrimitive.Close>
  );
}
