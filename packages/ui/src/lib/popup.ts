import { FOCUS_RING_INSET } from "./keyboard/focus";

const SURFACE = "outline-none";

export const BESIDE_MENU_OFFSET = 7;

export const FLOATING_SURFACE = "bg-menu text-ink-menu shadow-dropdown";

export const FLOATING_BAR = `${FLOATING_SURFACE} flex h-8 items-center gap-0.5 rounded-lg p-0.75`;

export const FLOATING_BAR_BUTTON =
  "flex size-6.5 shrink-0 items-center justify-center rounded-control text-icon outline-none hover:bg-menu-selected hover:text-ink focus-visible:bg-menu-selected aria-expanded:bg-alpha-8 aria-expanded:text-ink aria-pressed:bg-alpha-8 aria-pressed:text-ink [&>svg]:size-3.5";

export const FLOATING_BAR_LABEL_BUTTON =
  "flex h-6.5 shrink-0 items-center gap-1.5 rounded-control pr-2.25 pl-1.75 font-medium text-ink-menu text-label outline-none hover:bg-menu-selected hover:text-ink focus-visible:bg-menu-selected aria-expanded:bg-alpha-8 [&>svg]:size-3.5 [&>svg]:text-icon";

export const FLOATING_BAR_DIVIDER =
  "mx-0.75 h-3.5 w-px shrink-0 bg-border-subtle";

export const MESSAGE_BAR = `${FLOATING_SURFACE} flex h-9 items-center rounded-lg p-1`;

export const MESSAGE_BAR_BUTTON = `flex size-7 shrink-0 items-center justify-center rounded-control text-icon outline-none hover:bg-menu-selected hover:text-ink focus-visible:bg-menu-selected focus-visible:text-ink active:bg-alpha-8 active:text-ink aria-expanded:bg-alpha-8 aria-expanded:text-ink [&>svg]:size-4 ${FOCUS_RING_INSET}`;

const POPUP = `${SURFACE} rounded-lg border border-border bg-popover text-popover-foreground shadow-popup`;

const POP_STATES =
  "ease-out data-starting-style:scale-97 data-starting-style:opacity-0 data-ending-style:scale-97 data-ending-style:opacity-0";

const POP = `origin-(--transform-origin) transition-[opacity,scale] ${POP_STATES} motion-reduce:transition-opacity`;

export const POPUP_MOTION = `${POP} duration-enter data-ending-style:duration-exit`;

const MODAL_FADE =
  "transition-opacity duration-modal ease-out starting:opacity-0 data-ending-style:opacity-0 data-starting-style:opacity-0 data-ending-style:duration-modal-exit";

export const OVERLAY = `fixed inset-0 isolate z-50 bg-white/70 ${MODAL_FADE} dark:bg-black/70`;

export const LIGHTBOX = `group/lightbox ${MODAL_FADE}`;

export const LIGHTBOX_STAGE =
  "transition-[scale] duration-modal ease-out motion-safe:starting:scale-97 motion-safe:group-data-starting-style/lightbox:scale-97 motion-safe:group-data-ending-style/lightbox:scale-97 group-data-ending-style/lightbox:duration-modal-exit";

export const SCRIM_BACKDROP =
  "[[data-slot=dialog-overlay]:has(~&)]:bg-scrim! [[data-slot=sheet-overlay]:has(~&)]:bg-scrim!";

const MODAL_MOTION = `transition-[filter,opacity,scale] ${POP_STATES} starting:scale-97 starting:opacity-0 [--tw-duration:var(--transition-duration-modal-exit),var(--transition-duration-modal),var(--transition-duration-modal)] data-nested-dialog-open:duration-modal data-nested-dialog-open:[filter:opacity(0.6)] data-ending-style:duration-modal-exit motion-reduce:transition-[filter,opacity]`;

export const MODAL = `${POPUP} ${MODAL_MOTION} fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl sm:max-w-sm`;

export const POPOVER_SURFACE = `${SURFACE} rounded-lg bg-menu text-ink-menu shadow-dropdown`;

export const MENU_SURFACE = `${POPOVER_SURFACE} p-1`;

export const MENU_ITEM =
  "relative flex h-7.5 w-full min-w-0 cursor-default select-none items-center gap-2.25 rounded-control px-2 text-left text-ink-menu text-label leading-4.5 outline-hidden data-highlighted:bg-menu-selected data-popup-open:bg-menu-selected data-selected:bg-menu-selected data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg:not([class*='size-'])]:size-3.5 [&_svg:not([class*='text-'])]:text-icon [&_svg]:pointer-events-none [&_svg]:shrink-0";

export const MENU_LABEL =
  "flex h-6 items-center px-2 font-medium text-ink-subtle text-xs leading-4";

export const MENU_NOTE = "px-2 py-1.5 text-ink-faint text-xs leading-4";

export const MENU_FIELD =
  "mx-0.5 mb-1 flex h-8.5 shrink-0 items-center gap-2 rounded-md bg-fill-fold pr-2 pl-2.5 text-ink text-label ring-1 ring-border ring-inset [&_svg]:shrink-0 [&_svg]:text-ink-faint";

export const MENU_SEARCH =
  "flex h-7.5 shrink-0 items-center gap-2 px-2 text-ink text-label leading-4 [&_svg]:shrink-0 [&_svg]:text-icon";

export const MENU_HINT =
  "ml-auto shrink-0 truncate text-ink-subtle text-xs leading-4";

export const MENU_ICON = "size-3.5 shrink-0 text-icon";

export const MENU_MARK =
  "flex size-4 shrink-0 items-center justify-center [&_svg]:size-3.5";

export const MENU_CARET = "ml-auto size-3 shrink-0 text-ink-subtle";

export const MENU_SEPARATOR = "m-1 h-px bg-border-subtle";

export const PALETTE_PANEL =
  "top-35 transition-none! gap-0 overflow-clip rounded-palette border-0 bg-menu shadow-palette [[data-slot=dialog-overlay]:has(~&)]:transition-none!";

export const PALETTE_DIALOG = `${PALETTE_PANEL} w-150 sm:max-w-150 ${SCRIM_BACKDROP}`;

export const PALETTE_GROUP =
  "p-0 **:[[cmdk-group-heading]]:pb-1 **:[[cmdk-group-heading]]:text-ink-muted [&:first-child_[cmdk-group-heading]]:pt-1.5 **:[[cmdk-group-heading]]:pt-2.5";

export const PALETTE_ITEM =
  "h-8 gap-2 rounded-md px-2.5 py-0 text-label data-selected:bg-palette-selected data-[selected=true]:shadow-palette-row";

export const PALETTE_BAND = "border-palette-band-edge bg-palette-band";

export const PALETTE_HINT =
  "shrink-0 text-ink-muted text-xs leading-4 group-data-[selected=true]/command-item:text-ink-secondary";

export const PALETTE_ICON =
  "size-3.75 shrink-0 text-icon group-data-[selected=true]/command-item:text-ink-secondary";

export const PALETTE_NAME = "min-w-0 flex-1 truncate";

export const PALETTE_SELECTED_NAME =
  "group-data-[selected=true]/command-item:font-medium group-data-[selected=true]/command-item:text-ink";
