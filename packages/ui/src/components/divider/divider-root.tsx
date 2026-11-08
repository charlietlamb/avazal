import {
  DIVIDER_VARIANT,
  DividerContext,
  type DividerVariant,
} from "@avazal/ui/lib/styles/divider-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function DividerRoot({
  className,
  variant = "quiet",
  ...props
}: ComponentProps<"div"> & { readonly variant?: DividerVariant }) {
  return (
    <DividerContext value={variant}>
      <div
        className={cn(
          "flex shrink-0 items-center gap-2.5 px-6",
          DIVIDER_VARIANT[variant].row,
          className
        )}
        {...props}
      />
    </DividerContext>
  );
}
