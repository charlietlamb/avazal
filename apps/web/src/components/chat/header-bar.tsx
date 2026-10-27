import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function HeaderNote({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <span
      className={cn(
        "min-w-0 flex-1 truncate pl-1.5 text-2xs text-ink-subtle leading-3.5",
        className
      )}
    >
      {children}
    </span>
  );
}
