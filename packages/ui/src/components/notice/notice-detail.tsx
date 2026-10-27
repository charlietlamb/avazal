import { NOTICE_VARIANT, NoticeContext } from "@avazal/ui/lib/notice-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function NoticeDetail({ className, ...props }: ComponentProps<"span">) {
  const variant = use(NoticeContext);
  return (
    <span
      className={cn(NOTICE_VARIANT[variant].detail, className)}
      {...props}
    />
  );
}
