import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { MessageRefBody } from "@/components/chat/message-ref/message-ref-body";
import {
  MessageRefContext,
  type MessageRefSize,
} from "@/components/chat/message-ref/message-ref-context";
import { MessageRefHeader } from "@/components/chat/message-ref/message-ref-header";
import { MessageRefNotice } from "@/components/chat/message-ref/message-ref-notice";
import { MessageRefOpen } from "@/components/chat/message-ref/message-ref-open";
import { MessageRefSkeleton } from "@/components/chat/message-ref/message-ref-skeleton";
import { messageRefSurface } from "@/components/chat/message-ref/message-ref-styles";

function MessageRefRoot({
  children,
  className,
  size,
  ...props
}: ComponentProps<"div"> & { readonly size: MessageRefSize }) {
  return (
    <MessageRefContext value={size}>
      <div
        className={messageRefSurface(
          size,
          cn(
            "group/ref cursor-default transition-[background-color,box-shadow,scale] has-[>[data-ref-open]:hover]:inset-ring-line-strong has-[>[data-ref-open]:active]:scale-99 has-[>[data-ref-open]]:cursor-pointer has-[>[data-ref-open]:hover]:bg-alpha-4",
            className
          )
        )}
        {...props}
      >
        {children}
      </div>
    </MessageRefContext>
  );
}

function MessageRefContent({ children }: ComponentProps<"div">) {
  return (
    <div className="pointer-events-none relative flex min-w-0 flex-col gap-[inherit] [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
      {children}
    </div>
  );
}

export const MessageRef = Object.assign(MessageRefRoot, {
  Body: MessageRefBody,
  Content: MessageRefContent,
  Header: MessageRefHeader,
  Notice: MessageRefNotice,
  Open: MessageRefOpen,
  Skeleton: MessageRefSkeleton,
});
