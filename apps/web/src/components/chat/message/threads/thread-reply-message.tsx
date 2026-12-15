import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { memo } from "react";
import { replyInset } from "@/components/chat/message/layout/message-inset";
import { Message } from "@/components/chat/message/message";

export const ThreadReplyMessage = memo(function ThreadReplyMessage({
  continued,
  grouped,
  message,
}: {
  readonly continued: boolean;
  readonly grouped: boolean;
  readonly message: ChatMessage;
}) {
  return (
    <Message message={message} place="thread">
      <Message.Row className={replyInset({ continued, grouped })}>
        {grouped ? <Message.Gutter /> : <Message.Avatar />}
        <Message.Content>
          {grouped ? null : <Message.Header />}
          <Message.Details tone="quiet" />
        </Message.Content>
        <Message.HoverBar />
      </Message.Row>
    </Message>
  );
});
