import type { Conversation } from "@avazal/schema/chat";
import type { ThreadPage } from "@avazal/schema/chat-api";
import { conversationTitle, memberName } from "@/chat/chat-directory";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DotsIcon, SmallCheckIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { MessageItem } from "@/components/chat/message-item";

const MAX_NAMES = 2;

const participants = (names: readonly string[], includesMe: boolean) => {
  const shown = names.slice(0, MAX_NAMES);
  const rest = names.length - shown.length;
  const parts = [
    ...shown,
    ...(rest > 0 ? [`${rest} ${rest === 1 ? "other" : "others"}`] : []),
  ];
  return includesMe ? `${parts.join(", ")} and you` : parts.join(", ");
};

export function ThreadCard({
  conversation,
  thread,
}: {
  readonly conversation: Conversation | null;
  readonly thread: ThreadPage;
}) {
  const { me, members } = useChatDirectory();
  const replyIds = thread.root.thread?.replyMemberIds ?? [];
  const others = replyIds.filter((id) => id !== me);
  const hidden = (thread.root.thread?.replyCount ?? 0) - thread.replies.length;
  const target = {
    kind: "conversation" as const,
    conversationId: thread.root.conversationId,
    threadId: thread.root.id,
  };
  return (
    <article className="flex flex-col rounded-lg ring-1 ring-border ring-inset">
      <header className="flex h-10 shrink-0 items-center gap-1.5 border-border-subtle border-b pr-3 pl-4">
        {conversation === null ? null : (
          <ConversationIcon
            className="size-3 shrink-0 text-ink-muted"
            conversation={conversation}
          />
        )}
        <span className="truncate font-medium text-ink text-label leading-4">
          {conversation === null
            ? ""
            : conversationTitle(conversation, members)}
        </span>
        <span className="min-w-0 flex-1 truncate text-ink-subtle text-xs">
          {participants(
            others.map((id) => memberName(members, id)),
            me !== null && replyIds.includes(me)
          )}
        </span>
        {thread.root.thread?.following ? (
          <span className="flex h-6 shrink-0 items-center gap-1.5 rounded-sm px-2 shadow-line">
            <SmallCheckIcon className="text-ink-secondary" />
            <span className="font-medium text-ink text-xs">Following</span>
          </span>
        ) : null}
        <span className="flex size-6 shrink-0 items-center justify-center text-icon">
          <DotsIcon />
        </span>
      </header>
      <MessageItem inset="cardRoot" message={thread.root} showThread={false} />
      {hidden > 0 ? (
        <ChatLink
          className="w-fit pt-0.5 pr-4 pb-1 pl-11.5 font-medium text-ink-muted text-xs hover:text-ink"
          to={target}
        >
          {hidden === 1 ? "1 more reply" : `${hidden} more replies`}
        </ChatLink>
      ) : null}
      <div className="flex flex-col pt-1">
        {thread.replies.map((reply) => (
          <MessageItem
            inset="card"
            key={reply.id}
            message={reply}
            showThread={false}
          />
        ))}
        <div className="pt-1.5 pr-4 pb-3.5 pl-11.5">
          <ChatLink
            className="flex h-8 items-center rounded-md bg-raised px-2.5 text-ink-subtle text-label ring-1 ring-border ring-inset"
            to={target}
          >
            Reply…
          </ChatLink>
        </div>
      </div>
    </article>
  );
}
