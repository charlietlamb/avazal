import { KbdChord } from "@avazal/ui/components/kbd";
import { PALETTE_BAND } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export interface CommandMenuHint {
  readonly keys: string;
  readonly label: string;
}

const OPEN_HINTS: readonly CommandMenuHint[] = [
  { keys: "up down", label: "Move" },
  { keys: "left right", label: "Switch app" },
  { keys: "enter", label: "Open" },
  { keys: "mod+enter", label: "New tab" },
];

export function CommandMenuFooter({
  action,
  hints = OPEN_HINTS,
}: {
  readonly action?: ReactNode;
  readonly hints?: readonly CommandMenuHint[];
}) {
  return (
    <footer
      className={cn(
        "flex h-8 shrink-0 items-center gap-4 border-t px-4 text-ink-muted text-xs leading-4",
        PALETTE_BAND,
        action !== undefined && "h-10 pr-2"
      )}
    >
      {hints.map((hint) => (
        <span className="flex items-center gap-1.5" key={hint.label}>
          <KbdChord className="text-ink-secondary" keys={hint.keys} />
          {hint.label}
        </span>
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
