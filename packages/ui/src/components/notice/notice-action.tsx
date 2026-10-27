import { Button } from "@avazal/ui/components/button";
import {
  NOTICE_VARIANT,
  NoticeContext,
  type NoticeVariant,
} from "@avazal/ui/lib/notice-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { type ReactElement, use } from "react";

const DEFAULT_ACTION: Readonly<
  Record<NoticeVariant, ReactElement | undefined>
> = {
  strip: undefined,
  bar: <Button size="mail" variant="line" />,
  inline: <Button size="mail" variant="line" />,
  pane: <Button size="mail" variant="line" />,
  card: <Button size="compact-lg" variant="hairline-chip" />,
};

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
    render: render ?? DEFAULT_ACTION[variant],
  });
}
