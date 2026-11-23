import type { ConversationId } from "@avazal/schema/chat/ids";
import { useState } from "react";
import {
  keepLine,
  newLineKey,
  type StreamItem,
} from "@/chat/messages/stream-items";

interface HeldLine {
  readonly baseline: unknown;
  readonly before: string | null;
  readonly conversationId: ConversationId;
  readonly read: boolean;
}

const indexOf = (items: readonly StreamItem[], key: string) =>
  items.findIndex((item) => item.key === key);

const nextLine = (
  held: HeldLine,
  conversationId: ConversationId,
  items: readonly StreamItem[],
  live: string | null,
  baseline: unknown
): HeldLine => {
  const fresh: HeldLine = { baseline, before: live, conversationId, read: false };
  const same = held.conversationId === conversationId && held.baseline === baseline;
  if (same && held.before === live && !held.read) {
    return held;
  }
  if (!same || held.before === null) {
    return fresh;
  }
  if (live === null) {
    return held.read ? held : { ...held, read: true };
  }
  const at = indexOf(items, held.before);
  return held.read || at === -1 || indexOf(items, live) < at ? fresh : held;
};

/* The New line holds its place while you read through, and stays as a read line until you leave the conversation, so the stream never jumps. */
export function useReadLine({
  baseline,
  conversationId,
  items,
}: {
  readonly conversationId: ConversationId;
  readonly items: readonly StreamItem[];
  readonly baseline?: unknown;
}): readonly StreamItem[] {
  const live = newLineKey(items);
  const [held, setHeld] = useState<HeldLine>({
    baseline,
    before: live,
    conversationId,
    read: false,
  });
  const line = nextLine(held, conversationId, items, live, baseline);
  if (line !== held) {
    setHeld(line);
  }
  return line.before === null || line.before === live
    ? items
    : keepLine(items, line.before, live === null);
}
