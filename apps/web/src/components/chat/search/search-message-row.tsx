import type { Conversation } from "@avazal/schema/chat";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { previewText } from "@avazal/schema/chat-rich-text";
import { Badge } from "@avazal/ui/components/badge";
import { List } from "@avazal/ui/components/list";
import { cn } from "@avazal/ui/lib/utils";
import { type Members, speakerOf } from "@/chat/chat-directory";
import { searchTime } from "@/chat/search-format";
import { ActivityPlace } from "@/components/chat/activity-place";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { META_LANE, NAME_LANE, PLACE_LANE } from "@/components/chat/list-lanes";
import { HighlightedText } from "@/components/chat/search/highlighted-text";

const isReply = (message: ChatMessage) =>
  message.thread !== null && message.thread.rootId !== message.id;

const messageText = (message: ChatMessage) =>
  previewText(message.content) ??
  (message.files.map((file) => file.title ?? file.name).join(", ") ||
    "Attachment");

export function SearchMessageRow({
  conversation,
  members,
  message,
  terms,
}: {
  readonly conversation: Conversation | undefined;
  readonly members: Members;
  readonly message: ChatMessage;
  readonly terms: readonly string[];
}) {
  const { now } = useChatDirectory();
  const speaker = speakerOf(message.author, members);
  const reply = isReply(message);
  const text = messageText(message);
  return (
    <List.Row>
      <List.RowLink
        aria-label={`${speaker.name}: ${text}`}
        render={
          <ChatLink
            to={{
              kind: "conversation",
              conversationId: message.conversationId,
              threadId: reply ? (message.thread?.rootId ?? null) : null,
            }}
          />
        }
      />
      <ChatAvatar size="xs" speaker={speaker} />
      <List.Lane className={cn(NAME_LANE, "text-ink-secondary")}>
        <span className="truncate">{speaker.name}</span>
        {speaker.isApp ? <Badge variant="app">APP</Badge> : null}
      </List.Lane>
      <List.Lane className={PLACE_LANE}>
        <ActivityPlace
          conversation={conversation}
          members={members}
          thread={reply}
        />
      </List.Lane>
      <List.Text className="text-ink-muted">
        <HighlightedText terms={terms} text={text} />
      </List.Text>
      <List.Meta className={META_LANE}>
        <time dateTime={message.sentAt.toISOString()}>
          {searchTime(message.sentAt, now)}
        </time>
      </List.Meta>
    </List.Row>
  );
}
