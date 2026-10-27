import type { ChatMessage } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { useChatDisplay } from "@/chat/chat-display";
import { Message } from "@/components/chat/message";
import { streamInset } from "@/components/chat/message/message-inset";
import { hasAppBlocks } from "@/components/chat/message/message-payload";

export const StreamMessage = memo(function StreamMessage({
  continued,
  message,
}: {
  readonly continued: boolean;
  readonly message: ChatMessage;
}) {
  const compact = useChatDisplay().density === "compact";
  return (
    <Message message={message} place="stream">
      <Message.Row
        className={cn(
          streamInset({ compact, continued, grouped: false }),
          hasAppBlocks(message) && "py-2"
        )}
      >
        <Message.Avatar />
        <Message.Content>
          <Message.Header>
            <Message.Author />
            <Message.Time />
            <Message.Edited />
            <Message.ActionsLinkOut />
          </Message.Header>
          <Message.Broadcast />
          <Message.Body />
          <Message.Thread />
        </Message.Content>
        <Message.HoverBar />
      </Message.Row>
    </Message>
  );
});
