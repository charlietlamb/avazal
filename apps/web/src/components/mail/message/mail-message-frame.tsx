import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";
import { STREAM_INSET } from "@/components/chat/message/layout/message-inset";

export function MailMessageFrame({
  avatar,
  children,
  ...props
}: Omit<ComponentProps<"article">, "className"> & {
  readonly avatar: ReactNode;
}) {
  return (
    <article
      className={cn("flex gap-2", STREAM_INSET)}
      data-design="message"
      {...props}
    >
      {avatar}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>
    </article>
  );
}
