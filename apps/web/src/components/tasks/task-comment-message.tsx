import type { ChatMessage } from "@avazal/schema/chat-message";
import { Message } from "@/components/chat/message";

export function TaskCommentMessage({
  message,
}: {
  readonly message: ChatMessage;
}) {
  return (
    <Message message={message} place="thread">
      <Message.Row className="px-5">
        <Message.Avatar />
        <Message.Content>
          <Message.Header>
            <Message.Author />
            <Message.Time />
            <Message.Edited />
          </Message.Header>
          <Message.Body tone="quiet" />
        </Message.Content>
      </Message.Row>
    </Message>
  );
}
