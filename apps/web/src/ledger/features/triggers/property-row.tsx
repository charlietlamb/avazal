import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function PropertyRow({
  label,
  children,
  className,
  labelClassName,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: string;
  readonly labelClassName?: string;
}) {
  return (
    <div className={cn("flex h-8 shrink-0 items-center", className)}>
      <div
        className={cn(
          "w-24 shrink-0 text-ink-faint text-label/4.5",
          labelClassName
        )}
      >
        {label}
      </div>
      <div className="flex items-center gap-1.75 text-ink text-label/4.5">
        {children}
      </div>
    </div>
  );
}
