import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";

const CONTROL = `flex h-7 shrink-0 items-center gap-1.5 rounded-control px-2.5 font-medium text-ink text-xs leading-4 shadow-line outline-none hover:bg-alpha-4 ${FOCUS_RING} data-popup-open:bg-alpha-4 disabled:opacity-50`;

export const PILL_VARIANT = {
  action: CONTROL,
  filter: `${CONTROL} pr-2`,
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
