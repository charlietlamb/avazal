import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ConversationName({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "truncate font-semibold text-ink text-title tracking-control",
        className
      )}
      {...props}
    />
  );
}
