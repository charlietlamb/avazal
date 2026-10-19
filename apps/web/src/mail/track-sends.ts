import type {
  ComposeDraftId,
  ReplyRequest,
  ThreadDetail,
} from "@avazal/schema/mail-ai";
import type { SendAccepted } from "@avazal/schema/outbox";
import { pendingReplyMessage } from "@/mail/pending-replies";
import { recipientLabel } from "@/mail/send-phase";
import type { NewSend } from "@/mail/send-tracker";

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
    message: pendingReplyMessage(detail, reply, receipt),
  },
  recipient: recipientLabel(detail.draft?.recipients.to ?? []),
});
