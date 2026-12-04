import { OutboxStatus } from "@avazal/schema/mail/sending/outbox";

const MOVES = {
  scheduled: ["sending", "cancelled"],
  sending: ["sending", "scheduled", "sent", "failed"],
  sent: [],
  failed: [],
  cancelled: [],
} as const satisfies Record<OutboxStatus, readonly OutboxStatus[]>;

export const canMoveOutbox = (from: OutboxStatus, to: OutboxStatus) =>
  (MOVES[from] as readonly OutboxStatus[]).includes(to);

export const outboxSourcesOf = (to: OutboxStatus) =>
  OutboxStatus.literals.filter((from) => canMoveOutbox(from, to));
