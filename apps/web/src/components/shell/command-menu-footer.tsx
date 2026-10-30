import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const OPEN_HINTS: readonly string[] = [
  "↑↓ to move",
  "←→ to switch app",
  "↵ to open",
  "⌘↵ in new tab",
];

export function CommandMenuFooter({
  action,
  hints = OPEN_HINTS,
}: {
  readonly action?: ReactNode;
  readonly hints?: readonly string[];
}) {
  return (
    <footer
      className={cn(
        "flex h-9 shrink-0 items-center gap-4 border-border-subtle border-t px-4 text-ink-subtle text-xs leading-4",
        action !== undefined && "h-10 pr-2"
      )}
    >
      {hints.map((hint) => (
        <span key={hint}>{hint}</span>
      ))}
      {action === undefined ? null : (
        <>
          <span className="flex-1" />
          {action}
        </>
      )}
    </footer>
  );
}
