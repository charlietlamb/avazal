import type { Conversation } from "@avazal/schema/chat";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { speakerOf } from "@/chat/chat-directory";
import { useChatDisplay } from "@/chat/chat-display";
import type { OutboxEntry } from "@/chat/composer/outbox";
import { notSentLine } from "@/chat/composer/send-failure";
import { useChatSend } from "@/chat/composer/use-chat-send";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { AlertIcon } from "@/components/chat/composer/composer-icons";
import { FileCard } from "@/components/chat/file-card";
import { MessageHeader } from "@/components/chat/message-header";
import { messageInsetClass } from "@/components/chat/message-item";
import { RichTextView } from "@/components/chat/rich-text";

const ACTION =
  "rounded-xs font-medium text-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/30";

export function OutboxMessage({
  conversation,
  entry,
  inset,
  message,
}: {
  readonly conversation: Conversation;
  readonly entry: OutboxEntry;
  readonly inset: "stream" | "reply";
  readonly message: ChatMessage;
}) {
  const { members } = useChatDirectory();
  const compact = useChatDisplay().density === "compact";
  const chat = useChatSend(conversation);
  const speaker = speakerOf(message.author, members);
  const failed = entry.status._tag === "Failed" ? entry.status : null;
  return (
    <article
      aria-busy={failed === null}
      className={cn("relative flex gap-2.5", messageInsetClass(inset, compact))}
      data-outbox={entry.status._tag}
    >
      <ChatAvatar speaker={speaker} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <MessageHeader
          linksOut={false}
          message={message}
          speaker={speaker}
          withDay={false}
        />
        {message.content.blocks.length === 0 ? null : (
          <RichTextView content={message.content} />
        )}
        {message.files.map((file) => (
          <FileCard file={file} key={file.id} />
        ))}
        {entry.status._tag === "Waiting" ? (
          <p className="flex items-center gap-2 pt-0.5 text-xs" role="status">
            <span className="text-ink-subtle">
              Waiting for a connection to send
            </span>
            <button
              className={cn(ACTION, "text-ink-muted")}
              onClick={() => chat.discard(entry)}
              type="button"
            >
              Delete
            </button>
          </p>
        ) : null}
        {failed === null ? null : (
          <p className="flex items-center gap-2 pt-0.5 text-xs" role="alert">
            <AlertIcon
              className="shrink-0 text-destructive"
              strokeWidth="1.4"
            />
            <span className="text-destructive">
              {notSentLine(failed.reason)}
            </span>
            <button
              className={cn(ACTION, "text-ink")}
              onClick={() => chat.retry(entry)}
              type="button"
            >
              Retry
            </button>
            <button
              className={cn(ACTION, "text-ink-muted")}
              onClick={() => chat.discard(entry)}
              type="button"
            >
              Delete
            </button>
          </p>
        )}
      </div>
    </article>
  );
}
