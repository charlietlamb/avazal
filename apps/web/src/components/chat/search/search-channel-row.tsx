import type { Conversation } from "@avazal/schema/chat";
import { conversationTitle, type Members } from "@/chat/chat-directory";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { HighlightedText } from "@/components/chat/search/highlighted-text";
import { SEARCH_CARD_ROW } from "@/components/chat/search/search-card";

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
  return (
    <ChatLink
      className={SEARCH_CARD_ROW}
      to={{
        kind: "conversation",
        conversationId: conversation.id,
        threadId: null,
      }}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-chip text-icon">
        <ConversationIcon conversation={conversation} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-ink text-label">
          <HighlightedText
            terms={terms}
            text={conversationTitle(conversation, members)}
          />
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {note === null || note === "" ? "No description" : note}
          {conversation.archived ? " · Archived" : ""}
        </span>
      </span>
    </ChatLink>
  );
}
