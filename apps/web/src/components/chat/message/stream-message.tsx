import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { memo } from "react";
import { useChatDisplay } from "@/chat/view/chat-display";
import { streamInset } from "@/components/chat/message/layout/message-inset";
import { Message } from "@/components/chat/message/message";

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
        className={streamInset({ compact, continued, grouped: false })}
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
          <Message.Runs />
          <Message.Thread />
        </Message.Content>
        <Message.HoverBar />
      </Message.Row>
    </Message>
  );
});
