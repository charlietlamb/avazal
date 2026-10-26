import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

const KEYCAP =
  "h-4.5 min-w-4.5 rounded-tile bg-key px-1.25 font-medium text-2xs text-ink-muted leading-3 shadow-key";

const KBD_VARIANTS = {
  keycap: KEYCAP,
  inline:
    "h-4 min-w-4 rounded px-1 font-medium text-3xs text-current/70 leading-none border border-current/15 bg-current/10",
  brand:
    "size-4 rounded text-2xs leading-3 bg-brand-key text-brand-key-foreground",
} as const;

type KbdVariant = keyof typeof KBD_VARIANTS;

export function Kbd({
  className,
  variant = "keycap",
  ...props
}: ComponentProps<"kbd"> & { readonly variant?: KbdVariant }) {
  return (
    <kbd
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-sans tabular-nums",
        KBD_VARIANTS[variant],
        className
      )}
      {...props}
    />
  );
}
