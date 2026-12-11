import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function StreamFooter({
  children,
  className,
  reserveScrollbar = false,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly reserveScrollbar?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative z-10 shrink-0 pb-2",
        reserveScrollbar &&
          "grid grid-cols-[minmax(0,1fr)_auto] after:overflow-hidden after:[scrollbar-gutter:stable] after:[scrollbar-width:thin]"
      )}
      data-stream-footer=""
    >
      <div className={className}>{children}</div>
    </div>
  );
}
