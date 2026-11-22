import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerToolbar({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex h-7 shrink-0 items-center gap-0.5 pl-0.5", className)}
      {...props}
    />
  );
}
