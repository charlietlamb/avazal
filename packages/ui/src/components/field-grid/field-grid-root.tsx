import {
  FIELD_GRID_SIZE,
  FieldGridContext,
  type FieldGridSize,
} from "@avazal/ui/lib/styles/field-grid-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function FieldGridRoot({
  className,
  size,
  ...props
}: ComponentProps<"div"> & { readonly size: FieldGridSize }) {
  return (
    <FieldGridContext value={size}>
      <div
        className={cn("flex flex-wrap", FIELD_GRID_SIZE[size].grid, className)}
        {...props}
      />
    </FieldGridContext>
  );
}
