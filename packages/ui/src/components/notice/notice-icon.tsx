import { NOTICE_VARIANT, NoticeContext } from "@avazal/ui/lib/notice-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { use } from "react";

export function NoticeIcon({
  className,
  render,
  ...props
}: useRender.ComponentProps<"svg">) {
  const variant = use(NoticeContext);
  return useRender({
    defaultTagName: "svg",
    props: mergeProps<"svg">(
      { className: cn(NOTICE_VARIANT[variant].icon, className) },
      props
    ),
    render,
  });
}
