import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ToastTitle({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn("shrink-0 font-medium text-ink-secondary", className)}
      {...props}
    />
  );
}
