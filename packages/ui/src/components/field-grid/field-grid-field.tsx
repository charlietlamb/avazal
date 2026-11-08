import {
  FIELD_GRID_SIZE,
  FieldGridContext,
} from "@avazal/ui/lib/styles/field-grid-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function FieldGridField({
  className,
  span = "column",
  ...props
}: ComponentProps<"div"> & { readonly span?: "column" | "full" }) {
  const size = use(FieldGridContext);
  return (
    <div
      className={cn(
        "flex max-w-full flex-col gap-0.5",
        span === "full"
          ? "w-full"
          : cn("shrink-0", FIELD_GRID_SIZE[size].column),
        className
      )}
      {...props}
    />
  );
}
