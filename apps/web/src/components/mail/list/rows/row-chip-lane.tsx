import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function RowChipLane({
  children,
  className,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
}) {
  return (
    <span className={cn("flex w-26 shrink-0 justify-end", className)}>
      {children}
    </span>
  );
}
