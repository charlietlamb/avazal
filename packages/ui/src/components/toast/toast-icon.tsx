import {
  TOAST_ICON_TONE,
  type ToastIconTone,
} from "@avazal/ui/lib/notifications/toast-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function ToastIcon({
  className,
  render,
  tone,
  ...props
}: useRender.ComponentProps<"svg"> & { readonly tone: ToastIconTone }) {
  return useRender({
    defaultTagName: "svg",
    props: mergeProps<"svg">(
      {
        className: cn("size-3.75 shrink-0", TOAST_ICON_TONE[tone], className),
      },
      props
    ),
    render,
  });
}
