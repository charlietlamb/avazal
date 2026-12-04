import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RailFrameTiles({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("flex flex-col gap-1.5 pt-1.5", className)} {...props} />
  );
}
