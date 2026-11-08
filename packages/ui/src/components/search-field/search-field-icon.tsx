import {
  SEARCH_FIELD_VARIANT,
  SearchFieldContext,
} from "@avazal/ui/lib/styles/search-field-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { use } from "react";

export function SearchFieldIcon({
  className,
  render,
  ...props
}: useRender.ComponentProps<"svg">) {
  const variant = use(SearchFieldContext);
  return useRender({
    defaultTagName: "svg",
    props: mergeProps<"svg">(
      {
        className: cn(
          "shrink-0 text-icon",
          SEARCH_FIELD_VARIANT[variant].icon,
          className
        ),
      },
      props
    ),
    render,
  });
}
