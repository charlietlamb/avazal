import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RowFaceSubject({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn("shrink-0 font-medium text-label leading-4.5", className)}
      {...props}
    />
  );
}
