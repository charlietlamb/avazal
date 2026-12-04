import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerFrameBar({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-1 px-2 pt-1.5 pb-2",
        className
      )}
      {...props}
    />
  );
}
