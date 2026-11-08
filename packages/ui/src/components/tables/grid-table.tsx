import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function GridTable({
  caption,
  children,
  className,
}: {
  readonly caption?: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div className={cn("max-w-full overflow-x-auto", className)}>
      <table className="grid-table">
        {caption === undefined ? null : (
          <caption className="sr-only">{caption}</caption>
        )}
        {children}
      </table>
    </div>
  );
}
