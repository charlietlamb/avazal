import { DIALOG_FRAME } from "@avazal/ui/lib/styles/overlays/dialog-frame-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function DialogFrameNote({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn(DIALOG_FRAME.note, className)} {...props} />;
}
