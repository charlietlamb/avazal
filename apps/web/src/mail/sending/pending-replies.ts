import type { ReplyRequest, ThreadMessage } from "@avazal/schema/mail/ai";
import type { SendAccepted } from "@avazal/schema/mail/sending/outbox";
import { MailMessageWireId } from "@avazal/schema/mail/wire-ids";
import type { TrackedSend } from "@/mail/sending/send-phase";

const INGEST_TOLERANCE_MS = 2000;

export const pendingReplyMessage = (
  reply: ReplyRequest,
  accepted: SendAccepted
): ThreadMessage => ({
  id: MailMessageWireId.make(`pending:${accepted.outboxId}`),
  from: "",
  fromEmail: "",
  to: reply.recipients.to.join(", "),
  cc: reply.recipients.cc.join(", "),
  sentAt: accepted.sendAt,
  text: reply.body,
  html: null,
  fromOwner: true,
  attachments: (reply.attachments ?? []).map(
    ({ filename, contentType, size }) => ({ filename, contentType, size })
  ),
});

const showsMessage = (send: TrackedSend, threadId: string) =>
  send.origin.kind === "reply" &&
  send.origin.threadId === threadId &&
  send.phase._tag !== "Undone";

const ingested = (messages: readonly ThreadMessage[], pending: ThreadMessage) =>
  messages.some(
    (message) =>
      message.fromOwner &&
      message.sentAt.getTime() >= pending.sentAt.getTime() - INGEST_TOLERANCE_MS
  );

export interface ShownMessages {
  readonly messages: readonly ThreadMessage[];
  readonly outgoing: ReadonlyMap<string, TrackedSend>;
}

export const withPendingReplies = (
  messages: readonly ThreadMessage[],
  sends: Iterable<TrackedSend>,
  threadId: string
): ShownMessages => {
  const pending = [...sends]
    .filter((send) => showsMessage(send, threadId))
    .flatMap((send) =>
      send.origin.kind === "reply"
        ? [{ message: send.origin.message, send }]
        : []
    )
    .filter(({ message }) => !ingested(messages, message));
  return {
    messages: [...messages, ...pending.map(({ message }) => message)],
    outgoing: new Map(pending.map(({ message, send }) => [message.id, send])),
  };
};
