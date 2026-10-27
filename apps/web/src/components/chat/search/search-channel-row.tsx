import type { Conversation } from "@avazal/schema/chat";
import { mrkdwnToRichText } from "@avazal/slack/mrkdwn";
import { List } from "@avazal/ui/components/list";
import { conversationTitle, type Members } from "@/chat/chat-directory";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { HighlightedInlines } from "@/components/chat/search/highlighted-inlines";
import { HighlightedText } from "@/components/chat/search/highlighted-text";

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
    <List.Row>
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
      <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-chip text-icon">
        <ConversationIcon conversation={conversation} />
      </span>
      <List.Content>
        <List.Title>
          <HighlightedText terms={terms} text={title} />
        </List.Title>
        <List.Description>
          {note === null || note === "" ? (
            "No description"
          ) : (
            <HighlightedInlines
              content={mrkdwnToRichText(note)}
              terms={terms}
            />
          )}
          {conversation.archived ? " · Archived" : ""}
        </List.Description>
      </List.Content>
    </List.Row>
  );
}
