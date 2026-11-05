import { cn } from "@avazal/ui/lib/utils";

export type CellPlace = "sheet" | "pane";

export interface CellLook {
  readonly faint: boolean;
  readonly hint: string;
  readonly lane: string;
  readonly place: CellPlace;
}

const OPEN = "data-popup-open:bg-selected";

export const sheetLook = (faint: boolean): CellLook => ({
  faint,
  hint: "text-ink-faint text-label leading-4.5 opacity-0 group-hover/row:opacity-100 in-data-popup-open:opacity-100",
  lane: cn(
    "flex h-full w-full min-w-0 items-center gap-1.5 overflow-hidden px-3 text-left outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted",
    OPEN
  ),
  place: "sheet",
});

export const PANE_LOOK: CellLook = {
  faint: false,
  hint: "text-ink-faint text-label leading-4.5",
  lane: cn(
    "flex min-h-8 w-full min-w-0 items-center gap-1.5 rounded-sm text-left outline-none focus-visible:bg-alpha-4",
    OPEN
  ),
  place: "pane",
};

export const EDITING = "bg-selected";
