import {
  BADGE_DOT,
  type StatusTone,
} from "@avazal/ui/lib/styles/buttons/badge-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function BadgeDot({
  className,
  tone,
  ...props
}: ComponentProps<"span"> & { readonly tone: StatusTone }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        BADGE_DOT[tone],
        className
      )}
      {...props}
    />
  );
}
