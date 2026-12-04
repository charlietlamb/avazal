import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function PanelFrameSidebar({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) {
  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          "relative desktop:mt-0 mt-10 tabs-hidden:mt-1 mb-1 flex min-w-0 flex-1 flex-col overflow-hidden pt-1",
          className
        ),
      },
      props
    ),
    render,
  });
}
