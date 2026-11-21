import type { Conversation } from "@avazal/schema/chat/chat";
import { mrkdwnToRichText } from "@avazal/slack/mapping/mrkdwn/mrkdwn";
import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import {
  conversationTitle,
  type Members,
} from "@/chat/directory/chat-directory";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { NAME_LANE, PLACE_LANE } from "@/components/chat/list-lanes";
import { HighlightedInlines } from "@/components/chat/search/results/highlighted-inlines";
import { HighlightedText } from "@/components/chat/search/results/highlighted-text";
import { CONVERSATION_KIND } from "@/components/chat/shell/chat-menu-items";

export function SearchChannelRow({
  conversation,
  members,
  terms,
}: {
  readonly conversation: Conversation;
  readonly members: Members;
  readonly terms: readonly string[];
}) {
  const note = conversation.purpose ?? conversation.topic;
  const title = conversationTitle(conversation, members);
  return (
    <List.Row value={conversation.id}>
      <List.RowLink
        aria-label={`Open ${title}`}
        render={
          <ChatLink
            to={{
              kind: "conversation",
              conversationId: conversation.id,
              threadId: null,
            }}
          />
        }
      />
      <span className="flex size-4 shrink-0 items-center justify-center text-icon">
        <ConversationIcon className="size-3.5" conversation={conversation} />
      </span>
      <List.Lane className={cn(NAME_LANE, "text-ink-secondary")}>
        <span className="truncate">
          <HighlightedText terms={terms} text={title} />
        </span>
      </List.Lane>
      <List.Lane className={PLACE_LANE}>
        <span className="truncate">
          {CONVERSATION_KIND[conversation.kind]}
          {conversation.archived ? " · Archived" : ""}
        </span>
      </List.Lane>
      <List.Text className="text-ink-muted">
        {note === null || note === "" ? null : (
          <HighlightedInlines content={mrkdwnToRichText(note)} terms={terms} />
        )}
      </List.Text>
    </List.Row>
  );
}
