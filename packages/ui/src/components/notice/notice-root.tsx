import {
  NOTICE_VARIANT,
  NoticeContext,
  type NoticeVariant,
} from "@avazal/ui/lib/notice-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function NoticeRoot({
  className,
  render,
  variant,
  ...props
}: useRender.ComponentProps<"div"> & { readonly variant: NoticeVariant }) {
  const element = useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(NOTICE_VARIANT[variant].root, className),
        role: variant === "strip" ? "note" : undefined,
      },
      props
    ),
    render,
  });
  return <NoticeContext value={variant}>{element}</NoticeContext>;
}
