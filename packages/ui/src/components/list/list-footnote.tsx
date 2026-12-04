import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ListFootnote({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex h-11 shrink-0 items-center justify-end gap-2 px-3 pt-2",
        className
      )}
      {...props}
    />
  );
}
