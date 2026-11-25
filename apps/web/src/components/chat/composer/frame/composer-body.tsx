import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-1.5 px-2 pt-3 pb-2", className)}
      {...props}
    />
  );
}
