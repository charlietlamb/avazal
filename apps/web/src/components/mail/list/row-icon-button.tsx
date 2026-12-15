import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RowIconButton({
  className,
  ...props
}: ComponentProps<"button"> & { readonly "aria-label": string }) {
  return (
    <button
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-item text-icon outline-none hover:bg-alpha-4",
        FOCUS_RING,
        className
      )}
      type="button"
      {...props}
    />
  );
}
