import {
  DIVIDER_VARIANT,
  DividerContext,
} from "@avazal/ui/lib/styles/divider-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function DividerLabel({ className, ...props }: ComponentProps<"span">) {
  const variant = use(DividerContext);
  return (
    <span
      className={cn(
        "shrink-0 text-xs",
        DIVIDER_VARIANT[variant].label,
        className
      )}
      {...props}
    />
  );
}
