import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PillDetail({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "shrink-0 whitespace-nowrap font-normal text-ink-subtle text-label leading-4.5",
        className
      )}
      {...props}
    />
  );
}
