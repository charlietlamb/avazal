import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Badge } from "@avazal/ui/components/badge/badge";
import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import { type Members, speakerOf } from "@/chat/chat-directory";
import { activityTime } from "@/chat/chat-time";
import { laterPreview } from "@/chat/later-view";
import { isThreadReply, messageView } from "@/chat/message-view";
import { ActivityPlace } from "@/components/chat/activity-place";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { META_LANE, NAME_LANE, PLACE_LANE } from "@/components/chat/list-lanes";
import { HighlightedInlines } from "@/components/chat/search/highlighted-inlines";
import { HighlightedText } from "@/components/chat/search/highlighted-text";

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
  const reply = isThreadReply(message);
  const preview = laterPreview(message);
  return (
    <List.Row>
      <List.RowLink
        aria-label={`${speaker.name}: ${preview}`}
        render={<ChatLink to={messageView(message.conversationId, message)} />}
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
        {message.content.blocks.length > 0 ? (
          <HighlightedInlines content={message.content} terms={terms} />
        ) : (
          <HighlightedText terms={terms} text={preview} />
        )}
      </List.Text>
      <List.Meta className={META_LANE}>
        <time dateTime={message.sentAt.toISOString()}>
          {activityTime(message.sentAt, now)}
        </time>
      </List.Meta>
    </List.Row>
  );
}
