import { type PillLook, pillClass } from "@avazal/ui/lib/pill";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function Pill({
  className,
  on = false,
  render,
  variant,
  ...props
}: useRender.ComponentProps<"button"> & PillLook) {
  const toggle = variant === "toggle";
  return useRender({
    defaultTagName: toggle ? "button" : "span",
    props: mergeProps<"button">(
      {
        "aria-pressed": toggle ? on : undefined,
        className: pillClass({ on, variant }, className),
        type: toggle && render === undefined ? "button" : undefined,
      },
      props
    ),
    render,
  });
}
