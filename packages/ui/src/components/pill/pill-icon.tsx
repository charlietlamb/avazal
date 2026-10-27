import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function PillIcon({
  className,
  render,
  ...props
}: useRender.ComponentProps<"svg">) {
  return useRender({
    defaultTagName: "svg",
    props: mergeProps<"svg">({ className: cn("text-icon", className) }, props),
    render,
  });
}
