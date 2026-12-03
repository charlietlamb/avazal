import { cn } from "@avazal/ui/lib/utils";

export type CellPlace = "sheet" | "list" | "pane";

export interface CellLook {
  readonly faint: boolean;
  readonly hint: string;
  readonly lane: string;
  readonly named?: boolean;
  readonly place: CellPlace;
}

const OPEN = "data-popup-open:bg-selected";

export const PANE_TILE = cn(
  "rounded-sm outline-none transition-colors focus-visible:inset-ring focus-visible:inset-ring-tab-edge focus-visible:bg-alpha-4 enabled:active:bg-alpha-8 enabled:not-active:not-data-popup-open:hover:bg-alpha-4",
  OPEN
);

const looks = (look: Omit<CellLook, "faint">) => {
  const plain = { ...look, faint: false };
  const faint = { ...look, faint: true };
  return (done: boolean): CellLook => (done ? faint : plain);
};

export const sheetLook = looks({
  hint: "text-ink-faint text-label leading-4.5 opacity-0 group-hover/row:opacity-100 in-data-popup-open:opacity-100",
  lane: cn(
    "flex h-full w-full min-w-0 items-center gap-1.5 overflow-hidden px-3 text-left outline-none focus-visible:bg-alpha-4",
    OPEN
  ),
  place: "sheet",
});

export const listLook = looks({
  hint: "hidden",
  lane: cn(
    "flex h-7 min-w-0 max-w-full items-center justify-end gap-1.5 rounded-sm px-1.5 text-xs outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4",
    OPEN
  ),
  place: "list",
});

export const PANE_LOOK: CellLook = {
  faint: false,
  hint: "text-ink-faint text-label leading-4.5 transition-colors group-hover/lane:text-ink-muted",
  lane: cn(
    "group/lane -ml-2 flex min-h-7 min-w-0 flex-1 items-center gap-1.5 px-2 text-left",
    PANE_TILE
  ),
  place: "pane",
};

export const PAGE_PROPERTY_LOOK: CellLook = {
  ...PANE_LOOK,
  lane: cn(
    PANE_LOOK.lane,
    "[&_[data-design=choice-chip]]:bg-transparent [&_[data-design=choice-chip]]:px-0 [&_[data-design=choice-chip]]:font-normal [&_[data-design=choice-chip]]:text-label [&_[data-design=choice-chip]]:leading-4.5 [&_[data-design=choice-chip]]:shadow-none"
  ),
};

export const PANE_CHIP_LOOK: CellLook = {
  faint: false,
  hint: "flex min-w-0 items-center gap-1.5 text-ink-muted",
  lane: cn(
    "flex h-7 min-w-0 max-w-full items-center gap-1.5 px-2 text-ink text-xs leading-4 shadow-line [&_[data-design=choice-chip]]:bg-transparent [&_[data-design=choice-chip]]:px-0 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-icon",
    PANE_TILE,
    "rounded-control"
  ),
  named: true,
  place: "pane",
};

export const EDITING = "bg-selected";
