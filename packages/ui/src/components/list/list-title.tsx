import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ListTitle({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "truncate font-medium text-ink text-label leading-5",
        className
      )}
      {...props}
    />
  );
}
