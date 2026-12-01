import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export const FIELD_LABEL = "w-13 shrink-0 text-ink-faint text-xs leading-4";

export const FIELD_INPUT =
  "min-w-0 flex-1 bg-transparent text-ink-body text-xs leading-4 caret-caret outline-none placeholder:text-ink-subtle";

export const MAIL_LABEL = cn(FIELD_LABEL, "w-11 text-label leading-4.5");

export function ComposeField({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-10 shrink-0 items-center gap-2 border-border-subtle border-b-thin pr-3.5 pl-3.5",
        className
      )}
      data-design="compose-field"
    >
      {children}
    </div>
  );
}
