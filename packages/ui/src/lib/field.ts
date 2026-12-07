import { SURFACE_CONTROL } from "@avazal/ui/lib/theme/surface";
import { cva } from "class-variance-authority";

export const FIELD_SURFACE = `rounded-md border-control border-transparent ${SURFACE_CONTROL} outline-none transition-[color,background-color,border-color,box-shadow] ease-out focus-visible:border-foreground/35 focus-visible:ring-3 focus-visible:ring-foreground/5 focus-within:border-foreground/35 focus-within:ring-3 focus-within:ring-foreground/5 aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/20`;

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
