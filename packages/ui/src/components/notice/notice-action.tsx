import { Button } from "@avazal/ui/components/buttons/button";
import {
  NOTICE_VARIANT,
  NoticeContext,
  type NoticeVariant,
} from "@avazal/ui/lib/notifications/notice-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { type ReactElement, use } from "react";

const LINE = <Button size="mail" variant="line" />;

const ACTION_ELEMENT: Record<NoticeVariant, ReactElement | undefined> = {
  strip: undefined,
  bar: LINE,
  inline: LINE,
  callout: LINE,
  pane: LINE,
  card: <Button size="compact-lg" variant="hairline-chip" />,
  failure: <Button size="compact-lg" variant="hairline-chip" />,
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
    render: render ?? ACTION_ELEMENT[variant],
  });
}
