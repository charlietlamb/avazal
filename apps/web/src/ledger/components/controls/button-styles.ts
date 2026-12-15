import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";

const LEDGER_BUTTON =
  "inline-flex shrink-0 cursor-default items-center gap-1.5 rounded-[7px] font-medium text-label/4.5 outline-none transition-colors duration-control focus-visible:shadow-[0_0_0_2px_var(--color-panel),0_0_0_3px_var(--color-ink)] disabled:opacity-50";

const VARIANT = {
  primary: "bg-brand text-primary-foreground hover:bg-brand/90",
  ink: "bg-ink text-background hover:bg-ink/90",
  outline:
    "text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-alpha-4",
  danger:
    "bg-destructive/12 text-destructive shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-destructive)_30%,transparent)] hover:bg-destructive/16",
  ghost: "text-ink-muted hover:bg-alpha-4 hover:text-ink",
  chip: "bg-chip font-normal text-ink-muted text-xs/4 hover:bg-alpha-8",
} as const;

export type ButtonVariant = keyof typeof VARIANT;

export function ledgerButtonClass(variant: ButtonVariant, className?: string) {
  return cn(
    buttonVariants({ size: "mail", variant: null }),
    LEDGER_BUTTON,
    VARIANT[variant],
    className
  );
}
