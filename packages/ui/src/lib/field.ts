import { SURFACE_CONTROL } from "@avazal/ui/lib/theme/surface";
import { cva } from "class-variance-authority";

const FIELD_SURFACE = `rounded-md border-control border-transparent ${SURFACE_CONTROL} outline-none transition-[color,background-color,border-color,box-shadow] ease-out focus-visible:border-foreground/35 focus-visible:ring-3 focus-visible:ring-foreground/5 focus-within:border-foreground/35 focus-within:ring-3 focus-within:ring-foreground/5 aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/20`;

export const INLINE_FIELD =
  "min-w-0 flex-1 bg-transparent text-ink text-label outline-none placeholder:text-ink-subtle";

export const INSET_FIELD =
  "rounded-control bg-alpha-4 ring-1 ring-line-strong ring-inset focus-within:ring-edge";

export const fieldVariants = cva(
  `skeleton:skeleton-block ${FIELD_SURFACE} w-full min-w-0 px-3 text-sm placeholder:text-muted-foreground/70 disabled:pointer-events-none disabled:opacity-50`,
  {
    defaultVariants: { size: "default" },
    variants: {
      size: {
        sm: "h-7 text-xs",
        default: "h-8",
        lg: "h-10",
      },
    },
  }
);
