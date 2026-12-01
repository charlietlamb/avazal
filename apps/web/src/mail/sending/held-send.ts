import type { HeldReason } from "@avazal/schema/mail/sending/outbox";

const HELD_CLAUSES: Record<HeldReason, string> = {
  ownerReplied: "you replied in this thread after scheduling it",
  draftChanged: "this thread changed after you scheduled it",
};

export const heldSendNote = (reason: HeldReason | null) =>
  reason === null ? null : `Not sent: ${HELD_CLAUSES[reason]}.`;

export const heldSendReason = (reason: HeldReason) =>
  `${HELD_CLAUSES[reason].charAt(0).toUpperCase()}${HELD_CLAUSES[reason].slice(1)}.`;
