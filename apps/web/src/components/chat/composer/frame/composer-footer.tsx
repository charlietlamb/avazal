import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("flex items-center gap-2", className)} {...props} />
  );
}
