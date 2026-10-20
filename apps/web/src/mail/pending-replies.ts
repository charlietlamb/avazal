import type {
  ReplyRequest,
  ThreadDetail,
  ThreadMessage,
} from "@avazal/schema/mail-ai";
import type { SendAccepted } from "@avazal/schema/outbox";
import { isSettledPhase, type TrackedSend } from "@/mail/send-phase";

const INGEST_TOLERANCE_MS = 2000;

export const pendingReplyMessage = (
  detail: ThreadDetail,
  reply: ReplyRequest,
  accepted: SendAccepted
): ThreadMessage => ({
  id: `pending:${accepted.outboxId}`,
  from: "",
  fromEmail: "",
  to: detail.draft?.recipients.to.join(", ") ?? "",
  cc: detail.draft?.recipients.cc.join(", ") ?? "",
  sentAt: accepted.sendAt,
  text: reply.body,
  html: null,
  fromOwner: true,
  deliveryFailures: [],
  attachments: (reply.attachments ?? []).map(
    ({ filename, contentType, size }) => ({ filename, contentType, size })
  ),
});

const showsMessage = (send: TrackedSend, threadId: string) =>
  send.origin.kind === "reply" &&
  send.origin.threadId === threadId &&
  send.phase._tag !== "Scheduled" &&
  (!isSettledPhase(send.phase) || send.phase._tag === "Sent");

const ingested = (messages: readonly ThreadMessage[], pending: ThreadMessage) =>
  messages.some(
    (message) =>
      message.fromOwner &&
      message.sentAt.getTime() >= pending.sentAt.getTime() - INGEST_TOLERANCE_MS
  );

export interface ShownMessages {
  readonly messages: readonly ThreadMessage[];
  readonly sendingIds: ReadonlySet<string>;
}

export const withPendingReplies = (
  messages: readonly ThreadMessage[],
  sends: Iterable<TrackedSend>,
  threadId: string
): ShownMessages => {
  const pending = [...sends]
    .filter((send) => showsMessage(send, threadId))
    .flatMap((send) =>
      send.origin.kind === "reply" ? [send.origin.message] : []
    )
    .filter((message) => !ingested(messages, message));
  return {
    messages: [...messages, ...pending],
    sendingIds: new Set(pending.map((message) => message.id)),
  };
};
