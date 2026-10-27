import type { Conversation } from "@avazal/schema/chat";
import type { ThreadPage } from "@avazal/schema/chat-api";
import { Divider } from "@avazal/ui/components/divider";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import { IconButton } from "@avazal/ui/components/icon-button";
import { SidePane } from "@avazal/ui/components/side-pane";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { plural } from "@avazal/ui/lib/plural";
import { useRef } from "react";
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
import { OutboxMessage } from "@/components/chat/outbox-message";
import { useAutoRead } from "@/components/chat/use-auto-read";
import { useStickToBottom } from "@/components/chat/use-stick-to-bottom";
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
    <SidePane aria-label="Thread">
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
      <SkeletonScope loading={loading}>
        <SidePane.Body onScroll={stick.onScroll} ref={scroller}>
          <div className="flex flex-col pt-2" ref={content}>
            {thread.root.deletedAt === null ? (
              <ThreadRootMessage message={thread.root} />
            ) : (
              <DeletedMessage
                className={THREAD_ROOT_INSET}
                message={thread.root}
              />
            )}
            {thread.replies.length === 0 ? null : (
              <RepliesRule count={thread.replies.length} />
            )}
            {thread.replies.map((reply) =>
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
      </SkeletonScope>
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
