import type { ChatMessage } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { firstActions } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import { speakerOf } from "@/chat/chat-directory";
import { BroadcastLine } from "@/components/chat/broadcast-line";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { TrashIcon } from "@/components/chat/chat-icons";
import { hasAppBlocks, MessageBody } from "@/components/chat/message-body";
import { MessageHeader } from "@/components/chat/message-header";
import { ThreadSummary } from "@/components/chat/thread-summary";

const INSET = {
  stream: "px-6 py-1.5",
  root: "px-5 pt-3 pb-2.5",
  reply: "px-5 pt-2 pb-0.5",
  card: "px-4 py-1.5",
  cardRoot: "px-4 pt-3 pb-1.5",
} as const;

export type MessageInset = keyof typeof INSET;

function DeletedMessage({
  inset,
  message,
}: {
  readonly inset: MessageInset;
  readonly message: ChatMessage;
}) {
  return (
    <div className={cn("flex gap-2.5", INSET[inset])}>
      <span className="flex size-5 shrink-0 items-center justify-center rounded-item bg-chip text-ink-subtle">
        <TrashIcon />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-ink-subtle text-label">This message was deleted.</p>
        <ThreadSummary message={message} />
      </div>
    </div>
  );
}

const hasExtras = (message: ChatMessage) =>
  message.files.length > 0 ||
  message.attachments.length > 0 ||
  message.reactions.length > 0 ||
  (message.thread?.replyCount ?? 0) > 0;

export const MessageItem = memo(function MessageItem({
  inset = "stream",
  message,
  quiet = false,
  showThread = true,
}: {
  readonly inset?: MessageInset;
  readonly message: ChatMessage;
  readonly quiet?: boolean;
  readonly showThread?: boolean;
}) {
  const { members } = useChatDirectory();
  if (message.deletedAt !== null) {
    return <DeletedMessage inset={inset} message={message} />;
  }
  const speaker = speakerOf(message.author, members);
  const blocks = hasAppBlocks(message);
  return (
    <article
      className={cn(
        "flex gap-2.5",
        INSET[inset],
        blocks && inset === "stream" && "py-2"
      )}
      data-message={message.id}
    >
      <ChatAvatar speaker={speaker} />
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          hasExtras(message) ? "gap-1" : "gap-0.5"
        )}
      >
        <MessageHeader
          linksOut={blocks && firstActions(appBlocksOf(message)) !== null}
          message={message}
          speaker={speaker}
          withDay={inset === "card" || inset === "cardRoot"}
        />
        {message.thread?.broadcast ? <BroadcastLine message={message} /> : null}
        <MessageBody message={message} quiet={quiet} />
        {showThread ? <ThreadSummary message={message} /> : null}
      </div>
    </article>
  );
});
