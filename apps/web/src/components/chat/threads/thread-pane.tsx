import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useSearch } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useRunReplies } from "@/agents/use-run-replies";
import { rowKey } from "@/chat/composer/outbox/outbox";
import { usePendingMessages } from "@/chat/composer/outbox/use-pending-messages";
import { followsUp } from "@/chat/messages/stream-items";
import { useTypingClearsOnMessage } from "@/chat/realtime/use-realtime";
import { ThreadAgentStatus } from "@/components/chat/agent-status/thread-agent-status";
import { ThreadComposer } from "@/components/chat/composer/variants/thread-composer";
import { ComposerSlot } from "@/components/chat/composer-slot";
import type { ThreadContent } from "@/components/chat/conversation/conversation-screen";
import { DeletedMessage } from "@/components/chat/message/deleted-message";
import {
  THREAD_REPLY_INSET,
  THREAD_ROOT_INSET,
} from "@/components/chat/message/layout/message-inset";
import { MessageLoading } from "@/components/chat/message/message-loading";
import { MessageSignalsProvider } from "@/components/chat/message/message-signals";
import {
  createRunSight,
  RunSightContext,
} from "@/components/chat/message/run-card/run-sight";
import { ThreadReplyMessage } from "@/components/chat/message/threads/thread-reply-message";
import { ThreadRootMessage } from "@/components/chat/message/threads/thread-root-message";
import { EphemeralMessages } from "@/components/chat/stream/ephemeral/ephemeral-messages";
import { RepliesImporting } from "@/components/chat/stream/lines/replies-importing";
import { RepliesRule } from "@/components/chat/stream/lines/replies-rule";
import { OutboxMessage } from "@/components/chat/stream/outbox/outbox-message";
import { useAutoRead } from "@/components/chat/stream/reading/use-auto-read";
import { StreamFooter } from "@/components/chat/stream/stream-footer";
import { threadStreamKey } from "@/components/chat/stream/stream-scroll-position";
import { useStickToBottom } from "@/components/chat/stream/use-stick-to-bottom";
import { useStreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";
import { VirtualRows } from "@/components/chat/stream/virtual-rows";
import { ThreadPaneHeader } from "@/components/chat/threads/thread-pane-header";
import { ThreadRunBar } from "@/components/chat/threads/thread-run-bar";
import { InlineError } from "@/components/errors/inline-error";

const threadTarget = (
  replies: ThreadPage["replies"],
  message: string | undefined
) => {
  if (message === undefined) {
    return;
  }
  const index = replies.findIndex((reply) => reply.id === message);
  return index === -1 ? undefined : index;
};

export function ThreadPane({
  content: {
    failure,
    importing = false,
    loading,
    page: thread,
    rootReady,
    unread,
  },
  conversation,
}: {
  readonly content: ThreadContent;
  readonly conversation: Conversation;
}) {
  const pending = usePendingMessages(
    conversation.id,
    thread.root.id,
    thread.replies
  );
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [sight] = useState(createRunSight);
  const search = useSearch({ strict: false });
  const runReplies = useRunReplies(conversation.id);
  const replies = loading
    ? []
    : thread.replies.filter((reply) => !runReplies.has(reply.id));
  const rows = [...replies, ...pending.messages];
  const replyCount = loading ? 0 : rows.length;
  const grouped = (row: number) => {
    const message = rows[row];
    return message !== undefined && followsUp(rows[row - 1] ?? null, message);
  };
  const stream = useStreamVirtualizer({
    keys: rows.map((message) => rowKey(message.id)),
    scroller,
  });
  const target = threadTarget(replies, search.message);
  const stick = useStickToBottom({
    content,
    fromTop: unread,
    loading,
    resetKey: threadStreamKey(conversation.id, thread.root.id),
    scroller,
    sent: pending.messages.at(-1)?.id,
    target,
    virtualizer: stream.virtualizer,
  });
  const root = rootReady ? (
    <>
      {thread.root.deletedAt === null ? (
        <ThreadRootMessage message={thread.root} />
      ) : (
        <DeletedMessage className={THREAD_ROOT_INSET} message={thread.root} />
      )}
      {replyCount === 0 ? null : <RepliesRule count={replyCount} />}
      {importing ? <RepliesImporting /> : null}
      {loading ? <MessageLoading /> : null}
    </>
  ) : (
    <MessageLoading />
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
    <ComposerSlot className="px-4" conversation={conversation}>
      <ThreadComposer
        conversation={conversation}
        key={`${conversation.id}:${thread.root.id}`}
        rootId={thread.root.id}
      />
    </ComposerSlot>
  );
  return (
    <SidePane aria-label="Thread" className="relative" data-chat-dropzone="">
      <ThreadPaneHeader
        conversation={conversation}
        loading={loading}
        root={thread.root}
      />
      {failure ? (
        <>
          <SidePane.Body className="p-5">
            <InlineError
              error={failure.error}
              onRetry={failure.retry}
              subject="this thread"
            />
          </SidePane.Body>
          <div className="pb-3">{composer}</div>
        </>
      ) : (
        <RunSightContext value={sight}>
          <MessageSignalsProvider conversation={conversation}>
            <SidePane.Body onScroll={stick.onScroll} ref={scroller}>
              <div
                className="flex min-h-full shrink-0 flex-col pt-2 pb-5"
                ref={content}
              >
                <ThreadRunBar
                  conversationId={conversation.id}
                  rootId={thread.root.id}
                  sight={sight}
                />
                {root}
                <VirtualRows
                  linked={target}
                  renderRow={(row) => {
                    const reply = replies[row];
                    const run = {
                      continued: grouped(row + 1),
                      grouped: grouped(row),
                    };
                    if (reply !== undefined) {
                      return reply.deletedAt === null ? (
                        <ThreadReplyMessage {...run} message={reply} />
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
                    return message === undefined ||
                      entry === undefined ? null : (
                      <OutboxMessage
                        {...run}
                        conversation={conversation}
                        entry={entry}
                        inset="reply"
                        message={message}
                      />
                    );
                  }}
                  stream={stream}
                />
                <EphemeralMessages
                  conversation={conversation}
                  threadRootId={thread.root.id}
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
              </div>
            </SidePane.Body>
            <StreamFooter>{composer}</StreamFooter>
          </MessageSignalsProvider>
        </RunSightContext>
      )}
    </SidePane>
  );
}
