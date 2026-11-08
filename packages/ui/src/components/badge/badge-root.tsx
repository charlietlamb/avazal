import {
  type BadgeLook,
  badgeClass,
} from "@avazal/ui/lib/styles/buttons/badge-styles";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function BadgeRoot({
  className,
  render,
  size,
  tone,
  variant,
  ...props
}: useRender.ComponentProps<"span"> & BadgeLook) {
  const dot = variant === "dot" || variant === "ringed-dot";
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        "aria-hidden": dot || undefined,
        className: badgeClass({ size, tone, variant } as BadgeLook, className),
      },
      props
    ),
    render,
  });
}
