import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { externalOrg, orgsById } from "@/chat/channels/channel-admin";
import { usePendingMessages } from "@/chat/composer/outbox/use-pending-messages";
import { useOutboxEntries } from "@/chat/composer/sending/chat-write";
import { withPendingThreads } from "@/chat/composer/sending/thread-summary";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { isOwnMessage } from "@/chat/messages/own-message";
import { streamItems, withoutOpenDay } from "@/chat/messages/stream-items";
import { useTypingClearsOnMessage } from "@/chat/realtime/use-realtime";
import { useReadingColumn } from "@/chat/view/chat-display";
import { ChannelComposer } from "@/components/chat/composer/variants/channel-composer";
import { ComposerSlot } from "@/components/chat/composer-slot";
import { ConversationIntro } from "@/components/chat/conversation/conversation-intro";
import type { ConversationContent } from "@/components/chat/conversation/conversation-screen";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";
import { HistoryLimitLine } from "@/components/chat/stream/lines/history-limit-line";
import { MessageStream } from "@/components/chat/stream/message-stream";
import { useLinkedMessageTarget } from "@/components/chat/stream/use-linked-message-target";
import { InlineError } from "@/components/errors/inline-error";

const placeholderFor = (
  conversation: Conversation,
  title: string,
  org: string | null
) => {
  if (conversation.kind === "self") {
    return "Jot something down";
  }
  if (conversation.dmMemberId === null && conversation.kind !== "group") {
    return `Message #${title}`;
  }
  return org === null ? `Message ${title}` : `Message ${title} (${org})`;
};

export function ConversationStream({
  authors,
  autoFocus,
  autoRead,
  content,
  conversation,
  messageKeys,
  targetMessage,
}: {
  readonly authors: readonly ExternalId[];
  readonly autoFocus?: boolean;
  readonly autoRead: boolean;
  readonly content: ConversationContent;
  readonly conversation: Conversation;
  readonly messageKeys?: boolean;
  readonly targetMessage?: string;
}) {
  const { me, members, now, orgs, plan } = useChatDirectory();
  const provider = useServiceLabel();
  const dmOrg =
    conversation.dmMemberId === null
      ? null
      : externalOrg(members.get(conversation.dmMemberId), orgsById(orgs));
  const title = conversationTitle(conversation, members);
  const pending = usePendingMessages(conversation.id, null, content.messages);
  const outbox = useOutboxEntries();
  useTypingClearsOnMessage(conversation.id, null, content.messages);
  useLinkedMessageTarget(conversation, content);
  const messageActions = useMessageActions();
  const readingColumn = useReadingColumn();
  const editLast = () => {
    const own = content.messages.findLast(
      (message: ChatMessage) =>
        message.deletedAt === null && isOwnMessage(message, me)
    );
    if (own !== undefined) {
      messageActions?.store.set({ editing: { message: own, place: "stream" } });
    }
  };
  const footer = (
    <ComposerSlot className="px-4" conversation={conversation}>
      <ChannelComposer
        autoFocus={autoFocus}
        conversation={conversation}
        key={conversation.id}
        onEditLast={editLast}
        placeholder={placeholderFor(conversation, title, dmOrg?.name ?? null)}
      />
    </ComposerSlot>
  );
  if (content.failure && content.messages.length === 0) {
    return (
      <div className={cn("flex min-h-0 flex-1 flex-col pb-3", readingColumn)}>
        <div className="flex min-h-0 flex-1 items-start p-6">
          <InlineError
            error={content.failure.error}
            onRetry={content.failure.retry}
            subject="messages"
          />
        </div>
        {footer}
      </div>
    );
  }
  return (
    <MessageStream
      autoRead={{
        cursor: content.readCursor,
        enabled: autoRead,
        messages: content.messages,
      }}
      backfilling={content.backfilling}
      conversation={conversation}
      footer={footer}
      hasOlder={content.hasOlder || content.loading}
      historyCut={content.historyCut}
      intro={
        <>
          {plan === "free" && provider !== null ? (
            <HistoryLimitLine provider={provider} />
          ) : null}
          <ConversationIntro conversation={conversation} memberIds={authors} />
        </>
      }
      items={withoutOpenDay(
        streamItems(
          withPendingThreads(
            [...content.messages, ...pending.messages],
            outbox,
            me
          ),
          content.readCursor,
          me,
          now
        ),
        content.hasOlder
      )}
      loading={content.loading}
      messageKeys={messageKeys}
      older={content.older}
      pending={pending.entries}
      provider={provider}
      targetMessage={targetMessage}
    />
  );
}
