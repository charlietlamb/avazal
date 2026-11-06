import type { ConversationId } from "@avazal/schema/chat-ids";
import { useState } from "react";
import { keepReadLine, newLineKey, type StreamItem } from "@/chat/stream-items";

interface HeldLine {
  readonly before: string | null;
  readonly conversationId: ConversationId;
}

/* Once read, the New line fades but keeps its row until you leave the conversation, so the stream never jumps. */
export function useReadLine({
  conversationId,
  items,
}: {
  readonly conversationId: ConversationId;
  readonly items: readonly StreamItem[];
}): readonly StreamItem[] {
  const live = newLineKey(items);
  const [held, setHeld] = useState<HeldLine>({
    before: live,
    conversationId,
  });
  const same = held.conversationId === conversationId;
  const before = live ?? (same ? held.before : null);
  if (!same || before !== held.before) {
    setHeld({ before, conversationId });
  }
  return live === null && before !== null ? keepReadLine(items, before) : items;
}
