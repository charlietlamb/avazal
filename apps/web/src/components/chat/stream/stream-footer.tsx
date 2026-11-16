import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function StreamFooter({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 bg-[linear-gradient(to_top,var(--color-panel)_34px,transparent_34px)]",
        className
      )}
      data-stream-footer=""
    >
      {children}
    </div>
  );
}
