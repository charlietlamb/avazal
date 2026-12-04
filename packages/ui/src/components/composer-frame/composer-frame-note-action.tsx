import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerFrameNoteAction({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "shrink-0 rounded-xs text-ink-muted text-xs outline-none hover:text-ink focus-visible:text-ink",
        className
      )}
      type="button"
      {...props}
    />
  );
}
