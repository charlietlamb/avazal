import { TOAST_FRAME } from "@avazal/ui/lib/notifications/toast-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ToastRoot({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(TOAST_FRAME, className)}
      data-design="toast"
      {...props}
    />
  );
}
