import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { ChipPill } from "@/components/pills/chip-pill";

export const AMBIENT_LINK =
  "outline-none before:absolute before:inset-0 before:rounded-md focus-visible:before:ring-2 focus-visible:before:ring-ring/30";

export function AmbientChip({
  className,
  ...props
}: ComponentProps<typeof ChipPill>) {
  return (
    <ChipPill
      className={cn(
        "group/ambient relative hover:bg-alpha-8 hover:text-ink-secondary hover:ring-line-strong",
        className
      )}
      {...props}
    />
  );
}
