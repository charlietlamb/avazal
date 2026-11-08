import {
  SEARCH_FIELD_VARIANT,
  SearchFieldContext,
  type SearchFieldVariant,
} from "@avazal/ui/lib/styles/search-field-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function SearchFieldRoot({
  className,
  render,
  variant = "inline",
  ...props
}: useRender.ComponentProps<"label"> & {
  readonly variant?: SearchFieldVariant;
}) {
  const element = useRender({
    defaultTagName: "label",
    props: mergeProps<"label">(
      {
        className: cn(
          "flex shrink-0 items-center",
          SEARCH_FIELD_VARIANT[variant].root,
          className
        ),
      },
      props
    ),
    render,
  });
  return <SearchFieldContext value={variant}>{element}</SearchFieldContext>;
}
