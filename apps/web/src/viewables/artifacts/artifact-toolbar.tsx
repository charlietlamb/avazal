import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ArtifactToolbar({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex h-9 shrink-0 items-center gap-1 px-2.5", className)}
      role="toolbar"
      {...props}
    />
  );
}
