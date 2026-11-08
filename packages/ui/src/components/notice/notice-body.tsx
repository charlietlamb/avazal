import {
  NOTICE_VARIANT,
  NoticeContext,
} from "@avazal/ui/lib/notifications/notice-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function NoticeBody({ className, ...props }: ComponentProps<"div">) {
  const variant = use(NoticeContext);
  return (
    <div className={cn(NOTICE_VARIANT[variant].body, className)} {...props} />
  );
}
