import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cva } from "class-variance-authority";

export const iconButtonVariants = cva(
  `flex shrink-0 items-center justify-center outline-none ${FOCUS_RING}`,
  {
    variants: {
      variant: {
        default:
          "text-icon hover:bg-alpha-4 hover:text-ink disabled:opacity-50 data-popup-open:bg-alpha-4",
        secondary:
          "text-ink-secondary hover:bg-alpha-4 hover:text-ink disabled:opacity-50 data-popup-open:bg-alpha-4",
        faint: "text-ink-faint hover:bg-alpha-4",
        quiet: "text-ink-faint hover:bg-alpha-4 hover:text-ink-secondary",
        toolbar:
          "text-icon hover:bg-alpha-4 hover:text-ink-secondary aria-expanded:bg-alpha-8 aria-expanded:text-ink data-popup-open:bg-alpha-8 data-popup-open:text-ink",
      },
      size: {
        xs: "size-5 rounded-tile [&_svg]:size-3",
        sm: "size-6 rounded-sm [&_svg]:size-3.5",
        md: "size-6.5 rounded-sm",
        lg: "size-7 rounded-control [&_svg]:size-4",
      },
    },
    defaultVariants: { variant: "default", size: "sm" },
  }
);
