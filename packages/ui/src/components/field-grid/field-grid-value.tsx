import {
  FIELD_GRID_SIZE,
  FieldGridContext,
} from "@avazal/ui/lib/styles/field-grid-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { use } from "react";

export function FieldGridValue({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) {
  const size = use(FieldGridContext);
  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      { className: cn("tabular-nums", FIELD_GRID_SIZE[size].value, className) },
      props
    ),
    render,
  });
}
