import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { STREAM_INSET } from "@/components/chat/message/layout/message-inset";
import { MessageAvatar } from "@/components/mail/message/message-avatar";
import { MessageContent } from "@/components/mail/message/message-content";
import { OutgoingFooter } from "@/components/mail/sending/outgoing-footer";
import { OutgoingStatus } from "@/components/mail/sending/outgoing-status";
import { useEmailDocument } from "@/mail/email/use-email-document";
import { senderLabel } from "@/mail/people";
import type { SendPhase, TrackedSend } from "@/mail/sending/send-phase";
import { useOutgoingActions } from "@/mail/sending/use-outgoing-actions";

const DIMMED = new Set<SendPhase["_tag"]>([
  "Undoable",
  "Sending",
  "Retrying",
  "Scheduled",
]);

export function OutgoingMessage({
  message,
  send,
}: {
  readonly message: ThreadMessage;
  readonly send: TrackedSend;
}) {
  const body = useEmailDocument(message.html);
  const actions = useOutgoingActions(send);
  const dimmed = DIMMED.has(send.phase._tag);
  return (
    <article
      className={cn("flex gap-2", STREAM_INSET)}
      data-design="message"
      data-message={message.id}
      data-outgoing={send.phase._tag}
    >
      <MessageAvatar
        className={cn("mt-px", dimmed && "opacity-55")}
        message={message}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <header className="flex h-5 shrink-0 items-baseline gap-1.5">
          <span className="max-w-3/5 shrink-0 truncate font-semibold text-ink text-message tracking-[-0.011em]">
            {senderLabel(message)}
          </span>
          <OutgoingStatus actions={actions} message={message} send={send} />
        </header>
        <div className={cn("min-w-0", dimmed && "opacity-55")}>
          <MessageContent
            body={body}
            message={message}
            messageId={null}
            previous={null}
          />
        </div>
        <OutgoingFooter actions={actions} send={send} />
      </div>
    </article>
  );
}
