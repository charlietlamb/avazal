import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function GridSection({
  title,
  className,
  children,
}: {
  readonly title: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <section>
      <h2
        className={cn(
          "flex h-9 shrink-0 items-center px-2 font-medium text-ink-muted text-xs/4",
          className
        )}
      >
        {title}
      </h2>
      <div className="grid grid-cols-1 gap-3 pt-1 md:grid-cols-2 xl:grid-cols-3">
        {children}
      </div>
    </section>
  );
}
