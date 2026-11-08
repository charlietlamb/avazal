import { cva } from "class-variance-authority";

export const tagVariants = cva(
  "inline-flex shrink-0 items-center whitespace-nowrap rounded-sm shadow-hairline",
  {
    variants: {
      size: {
        xs: "h-4.5 gap-1 px-1.5 text-2xs leading-3",
        sm: "h-5.5 gap-1.5 px-2 text-xs leading-4",
        person: "h-6 gap-1.5 pr-2 pl-1 text-label leading-4",
      },
    },
    defaultVariants: { size: "sm" },
  }
);
