import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const CHIP = {
  sm: "h-4.5 px-1.5 text-2xs leading-3.5",
  md: "h-5 px-1.75 text-xs",
} as const;

export function TitleChip({
  children,
  size = "md",
}: {
  readonly children: ReactNode;
  readonly size?: keyof typeof CHIP;
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center rounded-sm bg-alpha-4 font-medium text-ink-muted ring-1 ring-border ring-inset",
        CHIP[size]
      )}
    >
      {children}
    </span>
  );
}
