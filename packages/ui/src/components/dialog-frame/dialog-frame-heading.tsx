import { DIALOG_FRAME } from "@avazal/ui/lib/styles/overlays/dialog-frame-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function DialogFrameHeading({
  className,
  ...props
}: ComponentProps<"div">) {
  return <div className={cn(DIALOG_FRAME.heading, className)} {...props} />;
}
