import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function DetailRow({
  label,
  className,
  labelClassName,
  children,
}: {
  readonly label: string;
  readonly className?: string;
  readonly labelClassName?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={cn("flex shrink-0 items-center", className)}>
      <div
        className={cn("shrink-0 text-ink-faint text-label/4.5", labelClassName)}
      >
        {label}
      </div>
      {children}
    </div>
  );
}
