import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { memo } from "react";
import { useChatDisplay } from "@/chat/chat-display";
import { Message } from "@/components/chat/message";
import { streamInset } from "@/components/chat/message/message-inset";

export const FollowUpMessage = memo(function FollowUpMessage({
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
        className={streamInset({ compact, continued, grouped: true })}
      >
        <Message.Gutter />
        <Message.Content>
          <Message.Broadcast />
          <Message.Body />
          <Message.Thread />
        </Message.Content>
        <Message.HoverBar />
      </Message.Row>
    </Message>
  );
});
