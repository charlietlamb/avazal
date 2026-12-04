import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function PanelFrameRoot({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) {
  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          "relative flex min-h-0 flex-1 overflow-clip rounded-pane border-(--pane-edge) border-thin bg-panel",
          className
        ),
      },
      props
    ),
    render,
  });
}
