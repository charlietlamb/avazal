import { DraftStatusTag } from "@avazal/schema/mail/ai";

/* A queued send that leaves Gmail is recorded as Sent whatever the draft became meanwhile. */
const MOVES = {
  Ready: ["Stale", "Sent", "Discarded", "Superseded"],
  Stale: ["Ready", "Stale", "Sent", "Discarded", "Superseded"],
  Failed: ["Sent", "Discarded"],
  Discarded: ["Sent"],
  Superseded: ["Sent"],
  Sent: [],
} as const satisfies Record<DraftStatusTag, readonly DraftStatusTag[]>;

export const canMoveDraft = (from: DraftStatusTag, to: DraftStatusTag) =>
  (MOVES[from] as readonly DraftStatusTag[]).includes(to);

export const draftSourcesOf = (to: DraftStatusTag) =>
  DraftStatusTag.literals.filter((from) => canMoveDraft(from, to));

export const openDraftStates = ["Ready", "Stale"] as const;
