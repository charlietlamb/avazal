import type { Conversation } from "@avazal/schema/chat";
import type { ThreadPage } from "@avazal/schema/chat-api";
import { Divider } from "@avazal/ui/components/divider";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import { IconButton } from "@avazal/ui/components/icon-button";
import { SidePane } from "@avazal/ui/components/side-pane";
import { plural } from "@avazal/ui/lib/plural";
import { useSearch } from "@tanstack/react-router";
import { useRef } from "react";
import type { LoadFailure } from "@/chat/chat-data";
import { conversationTitle } from "@/chat/chat-directory";
import { rowKey } from "@/chat/composer/outbox";
import { usePendingMessages } from "@/chat/composer/use-pending-messages";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { ThreadSourceMark } from "@/components/chat/chat-source-mark";
import { ThreadComposer } from "@/components/chat/composer/thread-composer";
import { ComposerSlot } from "@/components/chat/composer-slot";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { DeletedMessage } from "@/components/chat/message/deleted-message";
import {
  THREAD_REPLY_INSET,
  THREAD_ROOT_INSET,
} from "@/components/chat/message/message-inset";
import { ThreadReplyMessage } from "@/components/chat/message/thread-reply-message";
import { ThreadRootMessage } from "@/components/chat/message/thread-root-message";
import { MessageLoading } from "@/components/chat/message-loading";
import { OutboxMessage } from "@/components/chat/outbox-message";
import { RingSpinner } from "@/components/chat/ring-spinner";
import { useAutoRead } from "@/components/chat/use-auto-read";
import { useStickToBottom } from "@/components/chat/use-stick-to-bottom";
import { InlineError } from "@/components/errors/inline-error";
import { CloseIcon } from "@/components/mail/nav-icons";

function RepliesRule({ count }: { readonly count: number }) {
  return (
    <Divider className="h-7.5 px-5 pt-2.5 pb-1">
      <Divider.Label className="shrink">
        {plural(count, "reply", "replies")}
      </Divider.Label>
      <Divider.Rule className="bg-border-subtle" />
    </Divider>
  );
}

function RepliesImporting() {
  return (
    <output
      aria-live="polite"
      className="flex h-9 items-center gap-2 px-5 text-ink-muted text-xs"
    >
      <RingSpinner size={12} strokeWidth={2} />
      Loading replies from Slack…
    </output>
  );
}

export function ThreadPane({
  conversation,
  importing = false,
  loading,
  failure,
  thread,
}: {
  readonly conversation: Conversation;
  readonly importing?: boolean;
  readonly loading: boolean;
  readonly failure?: LoadFailure | null;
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
  const search = useSearch({ strict: false });
  const stick = useStickToBottom({
    targetMessage: search.message,
    content,
    loading,
    resetKey: `${conversation.id}:${thread.root.id}`,
    scroller,
  });
  useAutoRead({
    conversationId: conversation.id,
    cursor: null,
    enabled: !(search.message || loading) && thread.replies.length > 0,
    messages: thread.replies,
    threadRootId: thread.root.id,
  });
  return (
    <SidePane aria-label="Thread" className="relative" data-chat-dropzone="">
      <SidePane.Header className="pl-2.5" size="pane">
        <ThreadSourceMark root={thread.root} />
        <HeaderBar.Title>Thread</HeaderBar.Title>
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-ink-subtle text-label">
          in
          <ConversationIcon
            className="size-3 shrink-0 text-ink-faint"
            conversation={conversation}
          />
          <span className="truncate font-medium text-ink-faint">
            {conversationTitle(conversation, members)}
          </span>
        </span>
        <IconButton
          aria-label="Close thread"
          className="[&_svg]:size-3.5"
          nativeButton={false}
          render={
            <ChatLink
              to={{
                kind: "conversation",
                conversationId: conversation.id,
                threadId: null,
              }}
            />
          }
          size="lg"
          variant="toolbar"
        >
          <CloseIcon />
        </IconButton>
      </SidePane.Header>
      {failure ? (
        <SidePane.Body className="p-5">
          <InlineError
            error={failure.error}
            onRetry={failure.retry}
            subject="this thread"
          />
        </SidePane.Body>
      ) : (
        <SidePane.Body onScroll={stick.onScroll} ref={scroller}>
          <div className="flex flex-col pt-2" ref={content}>
            {loading ? <MessageLoading /> : null}
            {!loading &&
              (thread.root.deletedAt === null ? (
                <ThreadRootMessage message={thread.root} />
              ) : (
                <DeletedMessage
                  className={THREAD_ROOT_INSET}
                  message={thread.root}
                />
              ))}
            {loading || thread.replies.length === 0 ? null : (
              <RepliesRule count={thread.replies.length} />
            )}
            {!loading && importing ? <RepliesImporting /> : null}
            {(loading ? [] : thread.replies).map((reply) =>
              reply.deletedAt === null ? (
                <ThreadReplyMessage key={rowKey(reply.id)} message={reply} />
              ) : (
                <DeletedMessage
                  className={THREAD_REPLY_INSET}
                  key={rowKey(reply.id)}
                  message={reply}
                />
              )
            )}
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
        </SidePane.Body>
      )}
      <ComposerSlot className="px-5 pt-2" conversation={conversation}>
        <ThreadComposer
          conversation={conversation}
          key={`${conversation.id}:${thread.root.id}`}
          rootId={thread.root.id}
        />
      </ComposerSlot>
    </SidePane>
  );
}
