import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { List } from "@avazal/ui/components/list/list";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { activityTime } from "@/chat/chat-time";
import { messagesQuery } from "@/chat/data/chat-queries";
import { type Members, speakerOf } from "@/chat/directory/chat-directory";
import { laterPreview } from "@/chat/later/later-view";
import { isThreadReply, messageAt } from "@/chat/messages/message-view";
import { messageAnchor } from "@/chat/view/chat-view";
import { ActivityPlace } from "@/components/chat/activity/activity-place";
import { ChatLink } from "@/components/chat/chat-link";
import {
  META_LANE,
  NAME_LANE,
  PLACE_LANE,
  REPLIES_LANE,
} from "@/components/chat/list-lanes";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { HighlightedInlines } from "@/components/chat/search/results/highlighted-inlines";
import { HighlightedText } from "@/components/chat/search/results/highlighted-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { AppTag } from "@/components/chat/sources/app-tag";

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
  const { now, workspaceId } = useChatDirectory();
  const queryClient = useQueryClient();
  const target = messageAt(message.conversationId, message);
  const warm = () => {
    queryClient
      .prefetchQuery(
        messagesQuery(
          workspaceId,
          message.conversationId,
          messageAnchor(target)
        )
      )
      .catch(() => undefined);
  };
  const speaker = speakerOf(message.author, members);
  const reply = isThreadReply(message);
  const preview = laterPreview(message);
  const replies = reply ? 0 : (message.thread?.replyCount ?? 0);
  return (
    <List.Row value={`${message.conversationId}:${message.id}`}>
      <List.RowLink
        aria-label={`${speaker.name}: ${preview}`}
        render={<ChatLink onFocus={warm} onPointerEnter={warm} to={target} />}
      />
      <ChatAvatar size="xs" speaker={speaker} />
      <List.Lane className={cn(NAME_LANE, "text-ink-secondary")}>
        <span className="truncate">{speaker.name}</span>
        {speaker.isApp ? <AppTag /> : null}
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
      <List.Lane className={REPLIES_LANE}>
        {replies === 0 ? null : plural(replies, "reply", "replies")}
      </List.Lane>
      <List.Meta className={META_LANE}>
        <time dateTime={message.sentAt.toISOString()}>
          {activityTime(message.sentAt, now)}
        </time>
      </List.Meta>
    </List.Row>
  );
}
