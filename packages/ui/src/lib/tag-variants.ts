import { cva } from "class-variance-authority";

export const tagVariants = cva(
  "inline-flex shrink-0 items-center whitespace-nowrap rounded-sm shadow-[inset_0_0_0_1px_var(--hairline)]",
  {
    variants: {
      size: {
        xs: "h-[18px] gap-1 px-1.5 text-[11px] leading-3",
        sm: "h-[22px] gap-1.5 px-2 text-xs leading-4",
        person: "h-6 gap-1.5 pr-2 pl-1 text-[13px] leading-4",
      },
    },
    defaultVariants: { size: "sm" },
  }
);
