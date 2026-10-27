import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function Dot({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      className={cn("size-0.75 shrink-0 rounded-2xs bg-ink-subtle", className)}
      {...props}
    />
  );
}
