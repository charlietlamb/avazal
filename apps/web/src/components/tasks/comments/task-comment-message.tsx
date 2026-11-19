import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Message } from "@/components/chat/message/message";

export function TaskCommentMessage({
  message,
}: {
  readonly message: ChatMessage;
}) {
  return (
    <div data-design="todo-comment">
      <Message message={message} place="thread">
        <Message.Row className="gap-2.5 [&_[data-message-header]>.text-message]:font-medium [&_[data-message-header]>.text-message]:text-xs [&_[data-message-header]>.text-xs:has(time)]:text-2xs [&_[data-message-header]]:gap-2">
          <Message.Avatar size="comment" />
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
    </div>
  );
}
