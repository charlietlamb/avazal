import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RailFrameHead({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn("flex size-9 items-center justify-center", className)}
      {...props}
    />
  );
}
