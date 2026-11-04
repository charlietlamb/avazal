import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function MediaFailureRoot({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "flex size-full flex-col items-center justify-center gap-1.5 bg-fill-card px-4 text-center",
        className
      )}
      {...props}
    />
  );
}
