import type { Conversation } from "@avazal/schema/chat";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { useChatDisplay } from "@/chat/chat-display";
import type { OutboxEntry } from "@/chat/composer/outbox";
import { useChatSend } from "@/chat/composer/use-chat-send";
import { FileChips } from "@/components/chat/file-chips";
import { Message } from "@/components/chat/message";
import {
  streamInset,
  THREAD_REPLY_INSET,
} from "@/components/chat/message/message-inset";
import { OutboxStatusLine } from "@/components/chat/outbox-status-line";
import { RichTextView } from "@/components/chat/rich-text";

const BUSY: ReadonlySet<OutboxEntry["status"]["_tag"]> = new Set([
  "Sending",
  "Waiting",
  "Unsynced",
]);

export function OutboxMessage({
  conversation,
  continued = false,
  entry,
  grouped = false,
  inset,
  message,
}: {
  readonly continued?: boolean;
  readonly conversation: Conversation;
  readonly entry: OutboxEntry;
  readonly grouped?: boolean;
  readonly inset: "stream" | "reply";
  readonly message: ChatMessage;
}) {
  const compact = useChatDisplay().density === "compact";
  const chat = useChatSend(conversation);
  const busy = BUSY.has(entry.status._tag);
  return (
    <Message message={message} place={inset === "stream" ? "stream" : "thread"}>
      <article
        aria-busy={busy}
        className={cn(
          "relative flex gap-2",
          inset === "stream"
            ? streamInset({ compact, continued, grouped })
            : THREAD_REPLY_INSET
        )}
        data-outbox={entry.status._tag}
      >
        {grouped ? <span className="w-5 shrink-0" /> : <Message.Avatar />}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {grouped ? null : (
            <Message.Header>
              <Message.Author />
              <Message.Time />
            </Message.Header>
          )}
          <div className="flex flex-col gap-0.5 opacity-55">
            {message.content.blocks.length === 0 ? null : (
              <RichTextView className="leading-6" content={message.content} />
            )}
            <FileChips files={message.files} />
          </div>
          <OutboxStatusLine
            entry={entry}
            onDiscard={() => chat.discard(entry)}
            onRetry={() => chat.retry(entry)}
          />
        </div>
      </article>
    </Message>
  );
}
