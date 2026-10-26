import type { Conversation } from "@avazal/schema/chat";
import type { ThreadPage } from "@avazal/schema/chat-api";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useRef } from "react";
import { conversationTitle } from "@/chat/chat-directory";
import { rowKey } from "@/chat/composer/outbox";
import { usePendingMessages } from "@/chat/composer/use-pending-messages";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { ThreadSourceMark } from "@/components/chat/chat-source-mark";
import { ComposerSlot } from "@/components/chat/composer-slot";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { MessageItem } from "@/components/chat/message-item";
import { OutboxMessage } from "@/components/chat/outbox-message";
import { useAutoRead } from "@/components/chat/use-auto-read";
import { useStickToBottom } from "@/components/chat/use-stick-to-bottom";
import { CloseIcon } from "@/components/mail/nav-icons";

function RepliesRule({ count }: { readonly count: number }) {
  return (
    <div className="flex h-7.5 shrink-0 items-center gap-2.5 px-5 pt-2.5 pb-1">
      <span className="font-medium text-ink-subtle text-xs">
        {count === 1 ? "1 reply" : `${count} replies`}
      </span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function ThreadPane({
  conversation,
  loading,
  thread,
}: {
  readonly conversation: Conversation;
  readonly loading: boolean;
  readonly thread: ThreadPage;
}) {
  const { members } = useChatDirectory();
  const pending = usePendingMessages(
    conversation.id,
    thread.root.id,
    thread.replies
  );
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stick = useStickToBottom({
    content,
    resetKey: thread.root.id,
    scroller,
  });
  useAutoRead({
    conversationId: conversation.id,
    cursor: null,
    enabled: !loading && thread.replies.length > 0,
    messages: thread.replies,
    threadRootId: thread.root.id,
  });
  return (
    <aside className="flex w-95 shrink-0 flex-col border-border border-l max-lg:hidden">
      <header className="flex h-8 shrink-0 items-center justify-between border-border border-b pr-4 pl-4">
        <span className="flex min-w-0 items-center gap-1.5 text-xs">
          <ThreadSourceMark root={thread.root} />
          <span className="font-medium text-ink">Thread</span>
          <span className="text-ink-subtle">in</span>
          <ConversationIcon
            className="size-3 shrink-0 text-ink-faint"
            conversation={conversation}
          />
          <span className="truncate font-medium text-ink-faint">
            {conversationTitle(conversation, members)}
          </span>
        </span>
        <ChatLink
          aria-label="Close thread"
          className="flex size-5 items-center justify-center rounded-tile text-ink-faint hover:bg-alpha-4 [&_svg]:size-3"
          to={{
            kind: "conversation",
            conversationId: conversation.id,
            threadId: null,
          }}
        >
          <CloseIcon />
        </ChatLink>
      </header>
      <SkeletonScope loading={loading}>
        <div
          className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]"
          onScroll={stick.onScroll}
          ref={scroller}
        >
          <div className="flex flex-col pt-1.5" ref={content}>
            <MessageItem
              inset="root"
              message={thread.root}
              showThread={false}
            />
            {thread.replies.length === 0 ? null : (
              <RepliesRule count={thread.replies.length} />
            )}
            {thread.replies.map((reply) => (
              <MessageItem
                inset="reply"
                key={rowKey(reply.id)}
                message={reply}
                quiet
                showThread={false}
              />
            ))}
            {pending.messages.map((message) => {
              const entry = pending.entries.get(message.id);
              return entry === undefined ? null : (
                <OutboxMessage
                  conversation={conversation}
                  entry={entry}
                  inset="reply"
                  key={rowKey(message.id)}
                  message={message}
                />
              );
            })}
          </div>
        </div>
      </SkeletonScope>
      <ComposerSlot
        className="px-5 pt-2 pb-5"
        conversation={conversation}
        placeholder="Reply…"
        threadRootId={thread.root.id}
      />
    </aside>
  );
}
