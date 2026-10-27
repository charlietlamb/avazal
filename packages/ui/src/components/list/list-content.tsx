import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ListContent({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn("flex min-w-0 flex-1 flex-col", className)}
      {...props}
    />
  );
}
