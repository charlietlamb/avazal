import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ToastDetail({ className, ...props }: ComponentProps<"span">) {
  return (
    <span className={cn("truncate text-ink-muted", className)} {...props} />
  );
}
