import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import type { OutboxEntry } from "@/chat/composer/outbox/outbox";
import { useChatSend } from "@/chat/composer/sending/use-chat-send";
import { useChatDisplay } from "@/chat/view/chat-display";
import {
  replyInset,
  streamInset,
} from "@/components/chat/message/layout/message-inset";
import { Message } from "@/components/chat/message/message";
import { RunStartingCard } from "@/components/chat/message/run-card/run-starting-card";
import { OutboxStatusLine } from "@/components/chat/stream/outbox/outbox-status-line";
import { useFadeOnConfirm } from "@/components/chat/stream/outbox/use-fade-on-confirm";

const BUSY: ReadonlySet<OutboxEntry["status"]["_tag"]> = new Set([
  "Sending",
  "Delivered",
  "Waiting",
  "Unsynced",
]);
const BODY_TONE: Readonly<Record<OutboxEntry["status"]["_tag"], string>> = {
  Sending: "animate-send-stalled",
  Delivered: "",
  Unsynced: "",
  Waiting: "opacity-55",
  Failed: "opacity-55",
  Reconnect: "opacity-55",
  Unconfirmed: "opacity-55",
};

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
  const body = useFadeOnConfirm();
  return (
    <Message message={message} place={inset === "stream" ? "stream" : "thread"}>
      <article
        aria-busy={busy}
        className={cn(
          "group/message relative flex gap-2",
          inset === "stream"
            ? streamInset({ compact, continued, grouped })
            : replyInset({ continued, grouped })
        )}
        data-outbox={entry.status._tag}
      >
        {grouped ? <Message.Gutter /> : <Message.Avatar />}
        <Message.Content>
          {grouped ? null : (
            <Message.Header>
              <Message.Author />
              <Message.Time />
            </Message.Header>
          )}
          <div
            className={cn(
              "flex flex-col [&>:where(:not(:first-child))]:mt-1",
              BODY_TONE[entry.status._tag],
              entry.files.length > 0 && "[--send-grace:var(--send-grace-files)]"
            )}
            ref={body}
          >
            <Message.Body tone={inset === "reply" ? "quiet" : "default"} />
          </div>
          {entry.run === undefined ? null : (
            <RunStartingCard pick={entry.run} since={entry.createdAt} />
          )}
          <OutboxStatusLine
            entry={entry}
            onDiscard={() => chat.discard(entry)}
            onRetry={() => chat.retry(entry)}
          />
        </Message.Content>
      </article>
    </Message>
  );
}
