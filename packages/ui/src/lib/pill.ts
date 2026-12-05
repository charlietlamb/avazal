import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";

const CONTROL = `flex h-7 shrink-0 items-center gap-1.5 rounded-control px-2.5 font-medium text-ink text-xs leading-4 shadow-line outline-none hover:bg-alpha-4 ${FOCUS_RING} data-popup-open:bg-alpha-4 disabled:opacity-50`;

const COMPACT_FILTER =
  "inline-flex h-7 shrink-0 cursor-default items-center gap-1.5 rounded-control-compact px-2.5 outline-none transition-colors duration-control focus-visible:shadow-[0_0_0_2px_var(--color-panel),0_0_0_3px_var(--color-ink)] disabled:opacity-50";

export const PILL_VARIANT = {
  action: CONTROL,
  filter: `${CONTROL} pr-2`,
  "filter-filled": `${COMPACT_FILTER} bg-chip font-normal text-ink-muted text-xs/4 hover:bg-alpha-8`,
  "filter-outlined": `${COMPACT_FILTER} font-medium text-ink text-label/4.5 shadow-line hover:bg-alpha-4`,
  toggle: CONTROL,
} as const;

type PillVariant = keyof typeof PILL_VARIANT;

export interface PillLook {
  readonly on?: boolean;
  readonly variant: PillVariant;
}

export const pillClass = (
  { on = false, variant }: PillLook,
  className?: string
) => cn(PILL_VARIANT[variant], on && "bg-chip hover:bg-chip", className);
