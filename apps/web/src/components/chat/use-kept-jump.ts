import type { ConversationId } from "@avazal/schema/chat-ids";
import { useState } from "react";

export interface Jump {
  readonly count: number;
  readonly since: Date;
}

interface Kept {
  readonly conversationId: ConversationId;
  readonly jump: Jump | null;
}

const sameJump = (before: Jump | null, after: Jump | null) =>
  before === after ||
  (before !== null &&
    after !== null &&
    before.count === after.count &&
    before.since.getTime() === after.since.getTime());

/* The jump pill keeps its row until you leave the conversation, so hiding it never moves the stream. */
export function useKeptJump(
  conversationId: ConversationId,
  live: Jump | null
): Jump | null {
  const [kept, setKept] = useState<Kept>({ conversationId, jump: live });
  const same = kept.conversationId === conversationId;
  const jump = live ?? (same ? kept.jump : null);
  if (!(same && sameJump(kept.jump, jump))) {
    setKept({ conversationId, jump });
  }
  return same && sameJump(kept.jump, jump) ? kept.jump : jump;
}
