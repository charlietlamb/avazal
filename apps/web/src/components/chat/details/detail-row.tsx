import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function DetailRow({
  action,
  children,
  dense = false,
  title,
}: {
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly dense?: boolean;
  readonly title: string;
}) {
  return (
    <div className="flex items-center gap-4 border-border border-b py-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            "font-medium text-ink text-label",
            dense ? "leading-4" : "leading-5"
          )}
        >
          {title}
        </span>
        {children}
      </div>
      {action}
    </div>
  );
}

export function DetailValue({
  children,
  dense = false,
}: {
  readonly children: ReactNode;
  readonly dense?: boolean;
}) {
  return (
    <span
      className={cn(
        "max-w-110 text-ink-muted text-label",
        dense ? "leading-4" : "leading-5"
      )}
    >
      {children}
    </span>
  );
}
