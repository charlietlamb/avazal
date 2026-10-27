import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function QuoteBar({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      className={cn("w-0.75 shrink-0 rounded-2xs bg-line-strong", className)}
      {...props}
    />
  );
}
