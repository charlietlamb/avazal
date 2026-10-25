import { plainText } from "@avazal/schema/chat-rich-text";
import type { MessageList } from "@avazal/schema/chat-surfaces";
import { chatClock, chatDay, chatDayKey } from "@/chat/chat-time";
import { shortcodeText } from "@/chat/emoji";
import { sentDays } from "@/chat/sent-days";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { ListEmpty } from "@/components/chat/drafts/list-empty";
import { ListHeading } from "@/components/chat/drafts/list-heading";
import { SavedRow } from "@/components/chat/drafts/saved-row";

export function SentList({ page }: { readonly page: MessageList }) {
  const { now } = useChatDirectory();
  const days = sentDays(
    page.messages,
    (at) => chatDayKey(at),
    (at) => chatDay(at, now)
  );
  if (days.length === 0) {
    return (
      <ListEmpty
        description="Messages you send show up here, newest first."
        title="Nothing sent yet"
      />
    );
  }
  return days.map((day) => (
    <section className="flex flex-col" key={day.key}>
      <ListHeading>{day.label}</ListHeading>
      {day.messages.map((message) => (
        <SavedRow
          conversationId={message.conversationId}
          key={`${message.conversationId}:${message.id}`}
          overlay={
            <ChatLink
              aria-label="Open message"
              className="absolute inset-0 rounded-md outline-none"
              to={{
                kind: "conversation",
                conversationId: message.conversationId,
                threadId:
                  message.thread !== null &&
                  message.thread.rootId !== message.id
                    ? message.thread.rootId
                    : null,
              }}
            />
          }
          text={shortcodeText(plainText(message.content))}
          time={chatClock(message.sentAt)}
          timeWide={false}
        />
      ))}
    </section>
  ));
}
