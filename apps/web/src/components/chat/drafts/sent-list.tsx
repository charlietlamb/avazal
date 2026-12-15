import { displayText } from "@avazal/schema/chat/messages/emoji-text";
import type { MessageList } from "@avazal/schema/chat/surfaces";
import { List } from "@avazal/ui/components/list/list";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { groupByDay } from "@/chat/chat-time";
import { messageView } from "@/chat/messages/message-view";
import { SavedRow } from "@/components/chat/drafts/saved-row";
import { SentMessageMenu } from "@/components/chat/drafts/sent-message-menu";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SentList({ page }: { readonly page: MessageList }) {
  const { now } = useChatDirectory();
  const days = groupByDay(
    page.messages.toSorted(
      (left, right) => right.sentAt.getTime() - left.sentAt.getTime()
    ),
    (message) => message.sentAt,
    now
  );
  return (
    <List>
      {days.map((day) => (
        <List.Group key={day.key} label={day.label}>
          {day.items.map((message) => (
            <SavedRow
              actions={<SentMessageMenu message={message} />}
              conversationId={message.conversationId}
              key={`${message.conversationId}:${message.id}`}
              link={{
                label: "Open message",
                to: messageView(message.conversationId, message),
              }}
              text={displayText(message.content)}
              time={clock12(message.sentAt)}
            />
          ))}
        </List.Group>
      ))}
    </List>
  );
}
