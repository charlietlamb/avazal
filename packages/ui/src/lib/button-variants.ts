import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { SURFACE_CONTROL, SURFACE_CONTROL_HOVER } from "@avazal/ui/lib/surface";
import { cva } from "class-variance-authority";

const BUTTON =
  "group/button inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md border border-transparent bg-clip-padding font-medium tracking-control outline-none transition-[color,background-color,border-color,box-shadow,scale] duration-150 ease-out focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/20 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0";

const COMPACT = `flex shrink-0 items-center font-medium outline-none ${FOCUS_RING}`;

export const SOFT_FILL =
  "bg-tab ring-1 ring-border ring-inset hover:bg-alpha-8";

export const buttonVariants = cva("", {
  variants: {
    variant: {
      default: `${BUTTON} skeleton:skeleton-block bg-foreground text-background shadow-(--shadow-control) hover:bg-foreground/90`,
      outline: `${BUTTON} skeleton:skeleton-block ${SURFACE_CONTROL} ${SURFACE_CONTROL_HOVER} text-foreground`,
      ghost: `${BUTTON} hover:bg-alpha-4 hover:text-foreground aria-expanded:bg-alpha-4`,
      bare: `${BUTTON} text-muted-foreground hover:text-foreground aria-expanded:text-foreground`,
      brand: `${BUTTON} skeleton:skeleton-block bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-disabled disabled:text-disabled-foreground disabled:opacity-100`,
      line: `${BUTTON} skeleton:skeleton-block font-normal text-ink-secondary shadow-line hover:bg-selected`,
      quiet: `${BUTTON} font-normal text-ink-muted hover:text-ink`,
      danger: `${BUTTON} bg-destructive text-primary-foreground hover:bg-destructive/90 focus-visible:ring-destructive/20`,
      destructive: `${BUTTON} skeleton:skeleton-block border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive/15 focus-visible:ring-destructive/20`,
      titlebar: `${BUTTON} rounded-control text-icon hover:bg-alpha-4 hover:text-foreground disabled:text-ink-ghost disabled:opacity-100 aria-expanded:bg-alpha-4`,
      tab: `${COMPACT} bg-tab text-ink-menu inset-ring inset-ring-border hover:bg-tab-hover disabled:opacity-50`,
      hairline: `${COMPACT} text-ink shadow-line hover:bg-alpha-4 disabled:opacity-50`,
      "hairline-chip": `${COMPACT} text-ink shadow-line hover:bg-chip disabled:opacity-50 data-popup-open:bg-chip`,
      soft: `${COMPACT} ${SOFT_FILL} text-ink-menu transition-colors disabled:opacity-60 data-popup-open:bg-alpha-8 data-popup-open:ring-line-strong`,
    },
    size: {
      default: "h-8 gap-1.5 px-3 text-sm",
      sm: "h-7 gap-1.5 px-3.5 text-sm [&_svg:not([class*='size-'])]:size-3.5",
      lg: "h-10 gap-2 px-5 text-sm",
      "icon-sm": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
      "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3.5",
      mail: "h-7 gap-2 rounded-control px-2.5 text-label leading-4 tracking-normal active:scale-97",
      "mail-sm":
        "h-6.5 gap-2 rounded-sm px-2.5 text-xs leading-4 tracking-normal active:scale-97",
      "mail-icon":
        "size-7 rounded-sm text-icon hover:bg-selected hover:text-ink-secondary active:scale-97 [&_svg:not([class*='size-'])]:size-3.75",
      "compact-xs": "h-5.5 gap-1.25 rounded-item px-2 text-xs leading-4",
      "compact-sm": "h-6 rounded-sm px-2 text-xs leading-4",
      "compact-md": "h-7 justify-center rounded-control text-label leading-4",
      "compact-lg": "h-7.5 justify-center gap-1.5 rounded-control text-label",
    },
  },
  defaultVariants: { variant: "default", size: "default" },
});
