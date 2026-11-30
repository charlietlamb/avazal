import { pillClass } from "@avazal/ui/lib/pill";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";

export const TOOL =
  "flex size-7 shrink-0 items-center justify-center rounded-sm text-ink-muted outline-none hover:bg-alpha-4 hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ink-muted data-active:bg-chip data-active:text-ink data-popup-open:bg-chip data-popup-open:text-ink";

const GHOST_TOOL = cn(
  buttonVariants({ variant: "ghost", size: "toolbar" }),
  "text-ink-muted data-popup-open:bg-alpha-4 data-popup-open:text-ink [&>svg]:text-icon"
);

export const TOOL_ICON = cn(GHOST_TOOL, "w-7 px-0 hover:text-ink-secondary");

const TOOL_PILL = cn(GHOST_TOOL, "hover:text-ink");

export const toolPill = (on: boolean) =>
  cn(TOOL_PILL, on && "bg-chip text-ink hover:bg-chip");

export const MENU_ICON = "flex w-3.5 shrink-0 justify-center text-icon";

export const FIELD_ICON = `${MENU_ICON} [&_svg]:size-3.5`;

export const SELECT_PILL = pillClass(
  { variant: "filter" },
  "h-6 gap-1.5 pr-1.5 pl-2 [&>svg]:text-ink-faint"
);

export const MENU_COUNT = "ml-auto text-ink-faint text-xs tabular-nums";

export const CHIP =
  "flex h-6 min-w-0 shrink-0 items-center overflow-clip rounded-sm text-xs leading-4 shadow-line";

export const PART =
  "flex h-full min-w-0 items-center gap-1.5 whitespace-nowrap border-border px-1.5 outline-none not-first:border-l hover:bg-alpha-4 focus-visible:inset-ring focus-visible:inset-ring-ink-muted data-popup-open:bg-alpha-4";
