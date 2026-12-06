import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function AsideSection({
  label,
  count,
  className,
  children,
}: {
  readonly label: string;
  readonly count?: number;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <section className={cn("flex flex-col", className)}>
      <h3 className="flex h-7 items-center gap-1.5 text-ink-faint text-label/4.5">
        <span className="grow basis-0">{label}</span>
        {count === undefined ? null : (
          <span className="shrink-0 text-xs/4">{count}</span>
        )}
      </h3>
      {children}
    </section>
  );
}
