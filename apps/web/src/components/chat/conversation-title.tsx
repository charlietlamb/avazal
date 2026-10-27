import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function ConversationTitle({
  children,
  className,
  leading,
  trailing,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly leading?: ReactNode;
  readonly trailing?: ReactNode;
}) {
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-ink-secondary",
        className
      )}
    >
      {leading}
      <span className="truncate font-semibold text-ink text-title tracking-control">
        {children}
      </span>
      {trailing}
    </span>
  );
}
