import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { THREAD_REPLY_INSET } from "@/components/chat/message/layout/message-inset";
import { Message } from "@/components/chat/message/message";

export function ThreadReplyMessage({
  message,
}: {
  readonly message: ChatMessage;
}) {
  return (
    <Message message={message} place="thread">
      <Message.Row className={THREAD_REPLY_INSET}>
        <Message.Avatar />
        <Message.Content>
          <Message.Header>
            <Message.Author />
            <Message.Time />
            <Message.Edited />
            <Message.ActionsLinkOut />
          </Message.Header>
          <Message.Broadcast />
          <Message.Body tone="quiet" />
          <Message.Runs />
        </Message.Content>
        <Message.HoverBar />
      </Message.Row>
    </Message>
  );
}
