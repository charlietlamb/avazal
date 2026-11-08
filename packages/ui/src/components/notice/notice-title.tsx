import {
  NOTICE_VARIANT,
  NoticeContext,
} from "@avazal/ui/lib/notifications/notice-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function NoticeTitle({ className, ...props }: ComponentProps<"p">) {
  const variant = use(NoticeContext);
  return (
    <p className={cn(NOTICE_VARIANT[variant].title, className)} {...props} />
  );
}
