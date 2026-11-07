import type { HeldReason } from "@avazal/schema/mail/sending/outbox";

const HELD_NOTES: Record<HeldReason, string> = {
  ownerReplied: "Not sent: you replied in this thread after scheduling it.",
  draftChanged: "Not sent: this thread changed after you scheduled it.",
  sendBlocked: "Not sent: this can no longer be sent safely.",
  needsConfirmation: "Not sent: check the warnings and send again.",
};

export const heldSendNote = (reason: HeldReason | null) =>
  reason === null ? null : HELD_NOTES[reason];
