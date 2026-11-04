import { cn } from "@avazal/ui/lib/utils";

export type CellPlace = "sheet" | "pane";

export interface CellLook {
  readonly faint: boolean;
  readonly hint: string;
  readonly lane: string;
  readonly place: CellPlace;
}

const FOCUS = "outline-none focus-visible:bg-alpha-4";

const OPEN = "data-popup-open:inset-ring data-popup-open:inset-ring-ring";

export const sheetLook = (last: boolean, faint: boolean): CellLook => ({
  faint,
  hint: "text-ink-subtle text-xs leading-4 opacity-0 group-hover/row:opacity-100",
  lane: cn(
    "flex h-full w-full min-w-0 items-center gap-1.5 overflow-hidden pl-3 text-left",
    last ? "pr-6" : "pr-3",
    FOCUS,
    OPEN
  ),
  place: "sheet",
});

export const PANE_LOOK: CellLook = {
  faint: false,
  hint: "text-ink-subtle text-label leading-4.5",
  lane: cn(
    "flex min-h-8 w-full min-w-0 items-center gap-1.5 rounded-sm text-left",
    FOCUS,
    OPEN
  ),
  place: "pane",
};
