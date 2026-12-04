import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RailFrameAddButton({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "flex size-7 items-center justify-center rounded-full bg-chip text-icon outline-none hover:text-ink",
        FOCUS_RING,
        className
      )}
      type="button"
      {...props}
    />
  );
}
