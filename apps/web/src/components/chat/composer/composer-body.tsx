import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-1 px-1.5 pt-2.5 pb-1.5", className)}
      {...props}
    />
  );
}
