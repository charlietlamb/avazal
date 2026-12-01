import type {
  ComposeDraftId,
  ReplyRequest,
  ThreadDetail,
} from "@avazal/schema/mail/ai";
import type { SendAccepted } from "@avazal/schema/mail/sending/outbox";
import { pendingReplyMessage } from "@/mail/sending/pending-replies";
import { recipientLabel } from "@/mail/sending/send-phase";
import type { NewSend } from "@/mail/sending/send-tracker";

const accepted = (receipt: SendAccepted, acceptedAt: Date) => ({
  acceptedAt,
  outboxId: receipt.outboxId,
  sendAt: receipt.sendAt,
  undoUntil: receipt.undoUntil,
});

export const composeSend = (
  composeId: ComposeDraftId,
  to: readonly string[],
  receipt: SendAccepted,
  acceptedAt: Date
): NewSend => ({
  ...accepted(receipt, acceptedAt),
  origin: { kind: "compose", composeId },
  recipient: recipientLabel(to),
});

export const replySend = (
  detail: ThreadDetail,
  reply: ReplyRequest,
  receipt: SendAccepted,
  acceptedAt: Date
): NewSend => ({
  ...accepted(receipt, acceptedAt),
  origin: {
    kind: "reply",
    threadId: detail.thread.id,
    message: pendingReplyMessage(reply, receipt),
    reply,
  },
  recipient: recipientLabel(reply.recipients.to),
});
