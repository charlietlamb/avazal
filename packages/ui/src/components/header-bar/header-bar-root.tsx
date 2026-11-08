import {
  HEADER_BAR_SIZE,
  HeaderBarContext,
  type HeaderBarSize,
} from "@avazal/ui/lib/styles/navigation/header-bar-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function HeaderBarRoot({
  className,
  size,
  ...props
}: ComponentProps<"header"> & { readonly size: HeaderBarSize }) {
  return (
    <HeaderBarContext value={size}>
      <header
        className={cn(
          "flex shrink-0 items-center border-border border-b",
          HEADER_BAR_SIZE[size].root,
          className
        )}
        {...props}
      />
    </HeaderBarContext>
  );
}
