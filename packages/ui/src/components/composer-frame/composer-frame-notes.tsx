import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerFrameNotes({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-1 px-2 pb-1", className)}
      {...props}
    />
  );
}
