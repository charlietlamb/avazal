import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function AccessCard({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <section
      className={cn(
        "flex w-full max-w-120 flex-col rounded-panel bg-panel p-10 shadow-hairline",
        className
      )}
    >
      {children}
    </section>
  );
}
