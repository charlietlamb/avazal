import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export const NOTICE_ACTION =
  "inline-flex shrink-0 items-center gap-1 rounded-xs font-medium text-ink-secondary text-xs outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30";

export function NoticeStrip({
  action,
  children,
  className,
  icon,
}: {
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  readonly icon: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex h-9 shrink-0 items-center gap-2 border-border border-b bg-fill-card pr-4 pl-6 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-ink-faint",
        className
      )}
      role="note"
    >
      {icon}
      <p className="min-w-0 flex-1 truncate text-ink-muted text-xs">
        {children}
      </p>
      {action}
    </div>
  );
}
