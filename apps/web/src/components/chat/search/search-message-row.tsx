import type { Conversation } from "@avazal/schema/chat";
import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  conversationTitle,
  isDirect,
  type Members,
  speakerOf,
} from "@/chat/chat-directory";
import { searchTime } from "@/chat/search-format";
import { AppBadge } from "@/components/chat/app-badge";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { MessagePayload } from "@/components/chat/message/message-payload";
import { HighlightedContent } from "@/components/chat/search/highlighted-content";

const isReply = (message: ChatMessage) =>
  message.thread !== null && message.thread.rootId !== message.id;

const replyLabel = (count: number) =>
  count === 1 ? "1 reply" : `${count} replies`;

function Where({
  conversation,
  members,
  reply,
}: {
  readonly conversation: Conversation | undefined;
  readonly members: Members;
  readonly reply: boolean;
}) {
  if (conversation === undefined) {
    return null;
  }
  const title = conversationTitle(conversation, members);
  if (isDirect(conversation)) {
    return (
      <span className="truncate">
        {conversation.kind === "group" ? title : "Direct message"}
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-1">
      {reply ? <span className="shrink-0">Thread in</span> : null}
      <ConversationIcon
        className="size-3 shrink-0 text-ink-subtle"
        conversation={conversation}
      />
      <span className="truncate">{title}</span>
    </span>
  );
}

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
  const replies = reply ? 0 : (message.thread?.replyCount ?? 0);
  return (
    <div className="relative flex shrink-0 gap-3 border-border-subtle border-b py-3.5 has-[>a:focus-visible]:bg-alpha-4 has-[>a:hover]:bg-alpha-4">
      <ChatLink
        aria-label={`Open message from ${speaker.name}`}
        className="absolute inset-0 outline-none"
        to={{
          kind: "conversation",
          conversationId: message.conversationId,
          threadId: reply ? (message.thread?.rootId ?? null) : null,
        }}
      />
      <ChatAvatar speaker={speaker} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex h-5 min-w-0 items-center gap-2">
          <span className="shrink-0 truncate font-medium text-ink text-label">
            {speaker.name}
          </span>
          {speaker.isApp ? <AppBadge /> : null}
          <span className="flex min-w-0 items-center text-ink-faint text-xs">
            <Where
              conversation={conversation}
              members={members}
              reply={reply}
            />
          </span>
          <time
            className="shrink-0 text-ink-subtle text-xs"
            dateTime={message.sentAt.toISOString()}
          >
            {searchTime(message.sentAt, now)}
          </time>
        </span>
        {message.content.blocks.length > 0 ? (
          <HighlightedContent content={message.content} terms={terms} />
        ) : (
          <span className="relative flex flex-col gap-1">
            <MessagePayload message={message} tone="quiet" />
          </span>
        )}
        {replies > 0 ? (
          <span className="pt-0.5 font-medium text-ink-muted text-xs leading-4">
            {replyLabel(replies)}
          </span>
        ) : null}
      </span>
    </div>
  );
}
