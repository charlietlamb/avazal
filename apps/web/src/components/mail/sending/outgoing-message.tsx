import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { MailMessageFrame } from "@/components/mail/message/mail-message-frame";
import { MailMessageHeading } from "@/components/mail/message/mail-message-heading";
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
    <MailMessageFrame
      avatar={
        <MessageAvatar
          className={cn("mt-px", dimmed && "opacity-55")}
          message={message}
        />
      }
      data-message={message.id}
      data-outgoing={send.phase._tag}
    >
      <MailMessageHeading
        sender={senderLabel(message)}
        senderClassName="max-w-3/5 shrink-0 truncate"
      >
        <OutgoingStatus actions={actions} message={message} send={send} />
      </MailMessageHeading>
      <div className={cn("min-w-0", dimmed && "opacity-55")}>
        <MessageContent
          body={body}
          message={message}
          messageId={null}
          previous={null}
        />
      </div>
      <OutgoingFooter actions={actions} send={send} />
    </MailMessageFrame>
  );
}
