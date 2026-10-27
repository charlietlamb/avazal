import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function TabCount({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <span className={cn("text-ink-subtle tabular-nums", className)}>
      {children}
    </span>
  );
}
