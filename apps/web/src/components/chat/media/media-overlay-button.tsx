import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function MediaOverlayButton({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn("absolute inset-0 outline-none", className)}
      type="button"
      {...props}
    />
  );
}
