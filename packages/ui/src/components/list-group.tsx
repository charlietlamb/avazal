import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function ListGroup({
  children,
  className,
  label,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: ReactNode;
}) {
  return (
    <section className={cn("flex flex-col not-first:pt-2", className)}>
      <h3 className="flex h-7 shrink-0 items-end px-3 pb-1.5 font-medium text-ink-subtle text-xs leading-4">
        {label}
      </h3>
      {children}
    </section>
  );
}
