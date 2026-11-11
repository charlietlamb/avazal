import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { cn } from "@avazal/ui/lib/utils";
import { useSearch } from "@tanstack/react-router";
import { useRef } from "react";
import { rowKey } from "@/chat/composer/outbox/outbox";
import { usePendingMessages } from "@/chat/composer/outbox/use-pending-messages";
import type { LoadFailure } from "@/chat/data/chat-data";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { useTypingClearsOnMessage } from "@/chat/realtime/use-realtime";
import { ThreadAgentStatus } from "@/components/chat/agent-status/thread-agent-status";
import { ChatLink } from "@/components/chat/chat-link";
import { ThreadComposer } from "@/components/chat/composer/variants/thread-composer";
import { ComposerSlot } from "@/components/chat/composer-slot";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { DeletedMessage } from "@/components/chat/message/deleted-message";
import {
  THREAD_REPLY_INSET,
  THREAD_ROOT_INSET,
} from "@/components/chat/message/layout/message-inset";
import { MessageLoading } from "@/components/chat/message/message-loading";
import { ThreadReplyMessage } from "@/components/chat/message/threads/thread-reply-message";
import { ThreadRootMessage } from "@/components/chat/message/threads/thread-root-message";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { RepliesImporting } from "@/components/chat/stream/lines/replies-importing";
import { RepliesRule } from "@/components/chat/stream/lines/replies-rule";
import { OutboxMessage } from "@/components/chat/stream/outbox/outbox-message";
import { useAutoRead } from "@/components/chat/stream/reading/use-auto-read";
import { StreamFooter } from "@/components/chat/stream/stream-footer";
import { useStickToBottom } from "@/components/chat/stream/use-stick-to-bottom";
import { useStreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";
import { VirtualRows } from "@/components/chat/stream/virtual-rows";
import { ThreadFollowButton } from "@/components/chat/threads/thread-follow-button";
import { ThreadSourceMark } from "@/components/chat/threads/thread-source-mark";
import { InlineError } from "@/components/errors/inline-error";
import { CloseIcon } from "@/components/icons/app-icons";
import { usePaneId } from "@/panes/pane-context";
import { closePane } from "@/panes/pane-store";

const threadTarget = (thread: ThreadPage, message: string | undefined) => {
  if (message === undefined) {
    return;
  }
  const index = thread.replies.findIndex((reply) => reply.id === message);
  return index === -1 ? undefined : index;
};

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
  const paneId = usePaneId();
  const pending = usePendingMessages(
    conversation.id,
    thread.root.id,
    thread.replies
  );
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const search = useSearch({ strict: false });
  const replies = loading ? [] : thread.replies;
  const replyCount = loading ? 0 : replies.length + pending.messages.length;
  const stream = useStreamVirtualizer({
    keys: [...replies, ...pending.messages].map((message) =>
      rowKey(message.id)
    ),
    scroller,
  });
  const target = threadTarget(thread, search.message);
  const stick = useStickToBottom({
    content,
    loading,
    resetKey: `${conversation.id}:thread:${thread.root.id}`,
    scroller,
    sent: pending.messages.at(-1)?.id,
    target,
    virtualizer: stream.virtualizer,
  });
  const root = loading ? (
    <MessageLoading />
  ) : (
    <>
      {thread.root.deletedAt === null ? (
        <ThreadRootMessage message={thread.root} />
      ) : (
        <DeletedMessage className={THREAD_ROOT_INSET} message={thread.root} />
      )}
      {replyCount === 0 ? null : <RepliesRule count={replyCount} />}
      {importing ? <RepliesImporting /> : null}
    </>
  );
  useAutoRead({
    conversationId: conversation.id,
    cursor: null,
    enabled: !(search.message || loading) && thread.replies.length > 0,
    messages: thread.replies,
    threadRootId: thread.root.id,
  });
  useTypingClearsOnMessage(conversation.id, thread.root.id, thread.replies);
  const composer = (
    <ComposerSlot className="px-5 pt-2" conversation={conversation}>
      <ThreadComposer
        conversation={conversation}
        key={`${conversation.id}:${thread.root.id}`}
        rootId={thread.root.id}
      />
    </ComposerSlot>
  );
  return (
    <SidePane aria-label="Thread" className="relative" data-chat-dropzone="">
      {/* In a split pane this header is the pane's own: drag it to move the pane. */}
      <SidePane.Header
        className={cn(
          "pl-2.5",
          paneId !== null && "cursor-grab select-none active:cursor-grabbing"
        )}
        data-pane-drag={paneId ?? undefined}
        size="pane"
      >
        <ThreadSourceMark root={thread.root} />
        <HeaderBar.Title data-pane-title={paneId === null ? undefined : ""}>
          Thread
        </HeaderBar.Title>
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
        {loading ? null : (
          <ThreadFollowButton conversation={conversation} root={thread.root} />
        )}
        {paneId === null ? (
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
        ) : (
          <IconButton
            aria-label="Close thread"
            className="[&_svg]:size-3.5"
            onClick={() => closePane(paneId)}
            size="lg"
            variant="toolbar"
          >
            <CloseIcon />
          </IconButton>
        )}
      </SidePane.Header>
      {failure ? (
        <>
          <SidePane.Body className="p-5">
            <InlineError
              error={failure.error}
              onRetry={failure.retry}
              subject="this thread"
            />
          </SidePane.Body>
          {composer}
        </>
      ) : (
        <SidePane.Body onScroll={stick.onScroll} ref={scroller}>
          <div className="flex min-h-full shrink-0 flex-col pt-2" ref={content}>
            {root}
            <VirtualRows
              linked={target}
              renderRow={(row) => {
                const reply = replies[row];
                if (reply !== undefined) {
                  return reply.deletedAt === null ? (
                    <ThreadReplyMessage message={reply} />
                  ) : (
                    <DeletedMessage
                      className={THREAD_REPLY_INSET}
                      message={reply}
                    />
                  );
                }
                const message = pending.messages[row - replies.length];
                const entry =
                  message === undefined
                    ? undefined
                    : pending.entries.get(message.id);
                return message === undefined || entry === undefined ? null : (
                  <OutboxMessage
                    conversation={conversation}
                    entry={entry}
                    inset="reply"
                    message={message}
                  />
                );
              }}
              stream={stream}
            />
            {loading ? null : (
              <ThreadAgentStatus
                conversationId={conversation.id}
                latestReplyAt={
                  thread.replies.at(-1)?.sentAt ?? thread.root.sentAt
                }
                rootId={thread.root.id}
              />
            )}
            <StreamFooter className="mt-auto">{composer}</StreamFooter>
          </div>
        </SidePane.Body>
      )}
    </SidePane>
  );
}
