import { LIST_ROW_LINK } from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function ListRowLink({
  className,
  ref,
  render,
  ...props
}: useRender.ComponentProps<"a">) {
  return useRender({
    defaultTagName: "a",
    ref,
    render,
    props: mergeProps(
      { className: cn(LIST_ROW_LINK, className), "data-row-link": "" },
      props
    ),
  });
}
