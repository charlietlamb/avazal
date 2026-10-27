import { FOCUS_RING } from "@avazal/ui/lib/focus";
export const COMPOSER_TOOL = `flex size-6 shrink-0 items-center justify-center rounded-sm text-ink-faint outline-none transition-colors hover:bg-alpha-4 hover:text-ink-muted ${FOCUS_RING} aria-expanded:bg-alpha-8 aria-expanded:text-ink-secondary aria-pressed:bg-alpha-8 aria-pressed:text-ink-secondary [&_svg]:size-3.25`;

export const COMPOSER_STRIP =
  "flex h-9 shrink-0 items-center gap-2 border-border border-b-thin pr-2 pl-3 text-xs [&>svg]:shrink-0 [&>svg]:text-icon";

export const COMPOSER_STRIP_ACTION = `flex h-6 items-center rounded-item px-2 font-medium text-ink-muted text-xs outline-none transition-colors hover:bg-alpha-4 hover:text-ink ${FOCUS_RING} disabled:opacity-50`;
