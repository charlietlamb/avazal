import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RailFrameFoot({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("mt-auto flex flex-col items-center gap-2", className)}
      {...props}
    />
  );
}
