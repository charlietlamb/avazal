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
    <>
      <div aria-hidden className="h-5 shrink-0" />
      <div
        className={cn(
          "sticky bottom-0 z-10 bg-[linear-gradient(to_top,var(--color-panel)_36px,transparent_36px)]",
          className
        )}
        data-stream-footer=""
      >
        {children}
      </div>
    </>
  );
}
