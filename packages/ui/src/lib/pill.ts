import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";

const CONTROL = `flex h-7 shrink-0 items-center gap-1.5 rounded-control px-2.5 font-medium text-ink text-xs leading-4 shadow-line outline-none hover:bg-alpha-4 ${FOCUS_RING} data-popup-open:bg-alpha-4 disabled:opacity-50`;

export const PILL_VARIANT = {
  action: CONTROL,
  filter: `${CONTROL} pr-2`,
  toggle: CONTROL,
  inline: `mx-px inline-flex h-5.5 max-w-full items-center gap-1.25 rounded-sm pr-1.5 pl-1 align-middle font-medium text-sm leading-4.5 outline-none ring-1 ring-inset transition-colors ${FOCUS_RING} [&_svg]:size-3.25 [&_svg]:shrink-0`,
} as const;

export type PillVariant = keyof typeof PILL_VARIANT;

export const PILL_TONE = {
  plain:
    "bg-alpha-4 text-ink ring-border-subtle hover:bg-alpha-8 hover:ring-line-strong data-popup-open:bg-alpha-8 data-popup-open:ring-line-strong",
  attention:
    "bg-attention-surface text-attention ring-attention/25 hover:ring-attention/40 data-popup-open:ring-attention/40",
} as const;

export type PillTone = keyof typeof PILL_TONE;

const PILL_ON = "bg-chip hover:bg-chip";

export interface PillLook {
  readonly on?: boolean;
  readonly tone?: PillTone;
  readonly variant: PillVariant;
}

export const pillClass = (
  { on = false, tone = "plain", variant }: PillLook,
  className?: string
) =>
  cn(
    PILL_VARIANT[variant],
    variant === "inline" ? PILL_TONE[tone] : on && PILL_ON,
    className
  );
