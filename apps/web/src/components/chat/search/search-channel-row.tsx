import type { Conversation } from "@avazal/schema/chat";
import { mrkdwnToRichText } from "@avazal/slack/mrkdwn";
import { cn } from "@avazal/ui/lib/utils";
import { conversationTitle, type Members } from "@/chat/chat-directory";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { HighlightedInlines } from "@/components/chat/search/highlighted-inlines";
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
  const title = conversationTitle(conversation, members);
  return (
    <div
      className={cn(
        SEARCH_CARD_ROW,
        "relative has-[>a:focus-visible]:bg-alpha-4"
      )}
    >
      <ChatLink
        aria-label={`Open ${title}`}
        className="absolute inset-0 outline-none"
        to={{
          kind: "conversation",
          conversationId: conversation.id,
          threadId: null,
        }}
      />
      <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-chip text-icon">
        <ConversationIcon conversation={conversation} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-ink text-label">
          <HighlightedText terms={terms} text={title} />
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {note === null || note === "" ? (
            "No description"
          ) : (
            <HighlightedInlines
              content={mrkdwnToRichText(note)}
              terms={terms}
            />
          )}
          {conversation.archived ? " · Archived" : ""}
        </span>
      </span>
    </div>
  );
}
