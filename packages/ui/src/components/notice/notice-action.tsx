import { Button } from "@avazal/ui/components/button";
import { NOTICE_VARIANT, NoticeContext } from "@avazal/ui/lib/notice-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { use } from "react";

export function NoticeAction({
  className,
  render,
  ...props
}: useRender.ComponentProps<"button">) {
  const variant = use(NoticeContext);
  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(
      { className: cn(NOTICE_VARIANT[variant].action, className) },
      props
    ),
    render:
      render ??
      (variant === "strip" ? undefined : <Button size="mail" variant="line" />),
  });
}
