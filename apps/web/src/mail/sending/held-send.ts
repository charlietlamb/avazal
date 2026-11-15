import type { HeldReason } from "@avazal/schema/mail/sending/outbox";

const HELD_NOTES: Record<HeldReason, string> = {
  ownerReplied: "Not sent: you replied in this thread after scheduling it.",
  draftChanged: "Not sent: this thread changed after you scheduled it.",
};

export const heldSendNote = (reason: HeldReason | null) =>
  reason === null ? null : HELD_NOTES[reason];
