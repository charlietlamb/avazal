import type { DraftId, DraftStatus } from "@avazal/schema/mail/ai";
import type { HeldReason } from "@avazal/schema/mail/sending/outbox";
import { Option } from "effect";
import type { DraftConflictReason } from "../drafts/draft-errors";
import { type GuardedMessage, replyBlock } from "../replies/reply-guard";

const DRAFT_HOLDS: Record<DraftConflictReason, HeldReason> = {
  superseded: "ownerReplied",
  stale: "draftChanged",
  closed: "draftChanged",
  sending: "draftChanged",
};

export interface HeldDraftContext {
  readonly draft:
    | {
        readonly id: DraftId;
        readonly messageId: string;
        readonly status: DraftStatus;
      }
    | undefined;
  readonly messages: readonly GuardedMessage[];
}

export const draftHeldReason = (
  id: DraftId,
  context: HeldDraftContext | undefined
): Option.Option<HeldReason> => {
  const draft = context?.draft;
  if (context === undefined || draft?.id !== id) {
    return Option.some("draftChanged");
  }
  return Option.map(
    Option.fromNullable(replyBlock(draft, context.messages)),
    (reason) => DRAFT_HOLDS[reason]
  );
};
