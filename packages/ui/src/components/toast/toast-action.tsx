import { TOAST_BUTTON } from "@avazal/ui/lib/notifications/toast-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ToastAction({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        TOAST_BUTTON,
        "gap-1.5 px-2 text-ink-secondary text-label leading-4 has-[kbd]:pr-1.5",
        className
      )}
      type="button"
      {...props}
    />
  );
}
