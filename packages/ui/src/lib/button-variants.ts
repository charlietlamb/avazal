import { SURFACE_CONTROL, SURFACE_CONTROL_HOVER } from "@avazal/ui/lib/surface";
import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "group/button inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md border border-transparent bg-clip-padding font-medium tracking-[-0.01em] outline-none transition-[color,background-color,border-color,box-shadow,scale] duration-150 ease-out focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/20 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "skeleton:skeleton-block bg-foreground text-background shadow-(--shadow-control) hover:bg-foreground/90",
        outline: `skeleton:skeleton-block ${SURFACE_CONTROL} ${SURFACE_CONTROL_HOVER} text-foreground`,
        ghost:
          "hover:bg-alpha-4 hover:text-foreground aria-expanded:bg-alpha-4",
        bare: "text-muted-foreground hover:text-foreground aria-expanded:text-foreground",
        raised:
          "skeleton:skeleton-block border-0 bg-[linear-gradient(to_bottom,var(--foreground),color-mix(in_oklch,var(--foreground)_93%,var(--background)))] text-background shadow-[inset_0_1px_0_0_rgb(255_255_255/0.16),0_1px_2px_0_rgb(0_0_0/0.2),0_6px_16px_-6px_rgb(0_0_0/0.45)] transition-[filter,box-shadow] hover:brightness-110 dark:shadow-[inset_0_1px_0_0_rgb(255_255_255),inset_0_-1px_0_0_rgb(0_0_0/0.18),0_0_0_1px_rgb(0_0_0/0.7)]",
        brand:
          "bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-disabled disabled:text-disabled-foreground disabled:opacity-100",
        line: "font-normal text-ink-secondary shadow-[inset_0_0_0_1px_var(--ring-line)] hover:bg-selected",
        quiet: "font-normal text-ink-muted hover:text-ink",
        destructive:
          "skeleton:skeleton-block border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive/15 focus-visible:ring-destructive/20",
      },
      size: {
        default: "h-8 gap-1.5 px-3 text-sm",
        sm: "h-7 gap-1.5 px-3.5 text-sm [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-5 text-sm",
        icon: "size-8",
        "icon-sm": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3.5",
        mail: "h-7 gap-2 rounded-[7px] px-2.5 text-[13px] leading-4 tracking-normal active:scale-[0.97]",
        "mail-sm":
          "h-[26px] gap-2 rounded-sm px-2.5 text-xs leading-4 tracking-normal active:scale-[0.97]",
        "mail-icon":
          "size-7 rounded-sm text-icon hover:bg-selected hover:text-ink-secondary active:scale-[0.97] [&_svg:not([class*='size-'])]:size-[15px]",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);
