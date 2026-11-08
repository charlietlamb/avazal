import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { MessageList } from "@avazal/schema/chat/surfaces";
import { List } from "@avazal/ui/components/list/list";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { groupByDay } from "@/chat/chat-time";
import { messageView } from "@/chat/messages/message-view";
import { ChatLink } from "@/components/chat/chat-link";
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
              actions={
                <>
                  <ChatLink
                    className={buttonVariants({
                      size: "compact-sm",
                      variant: "tab",
                    })}
                    to={messageView(message.conversationId, message)}
                  >
                    Open
                  </ChatLink>
                  <SentMessageMenu message={message} />
                </>
              }
              conversationId={message.conversationId}
              key={`${message.conversationId}:${message.id}`}
              overlay={
                <List.RowLink
                  aria-label="Open message"
                  render={
                    <ChatLink
                      to={messageView(message.conversationId, message)}
                    />
                  }
                />
              }
              text={shortcodeText(plainText(message.content))}
              time={clock12(message.sentAt)}
            />
          ))}
        </List.Group>
      ))}
    </List>
  );
}
