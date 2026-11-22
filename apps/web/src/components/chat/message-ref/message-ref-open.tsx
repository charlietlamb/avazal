import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function MessageRefOpen({
  render,
  ...props
}: useRender.ComponentProps<"button">) {
  return useRender({
    defaultTagName: "button",
    props: mergeProps(
      {
        "aria-label": "Go to message",
        "data-ref-open": "",
        className: cn(
          "absolute inset-0 rounded-[inherit] outline-none",
          FOCUS_RING
        ),
        type: render === undefined ? "button" : undefined,
      },
      props
    ),
    render,
  });
}
