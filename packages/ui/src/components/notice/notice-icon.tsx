import {
  NOTICE_VARIANT,
  NoticeContext,
  type NoticeVariant,
} from "@avazal/ui/lib/notifications/notice-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { type ReactElement, use } from "react";

const GLYPH: Partial<Record<NoticeVariant, ReactElement>> = {
  failure: <WarningCircleIcon aria-hidden />,
};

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
    render: render ?? GLYPH[variant],
  });
}
