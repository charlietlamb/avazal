import { TOAST_BUTTON } from "@avazal/ui/lib/notifications/toast-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ToastDismiss({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      aria-label="Dismiss"
      className={cn(
        TOAST_BUTTON,
        "size-7 justify-center text-ink-faint",
        className
      )}
      type="button"
      {...props}
    />
  );
}
