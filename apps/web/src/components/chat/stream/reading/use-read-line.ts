import type { ConversationId } from "@avazal/schema/chat/ids";
import { useMemo, useState } from "react";
import {
  keepLine,
  newLineKey,
  type StreamItem,
} from "@/chat/messages/stream-items";

interface HeldLine {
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
  preserve: boolean
): HeldLine => {
  const fresh: HeldLine = { before: live, conversationId, read: false };
  const same = preserve && held.conversationId === conversationId;
  if (
    held.conversationId === conversationId &&
    held.before === live &&
    !held.read
  ) {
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
  preserve = true,
  conversationId,
  items,
}: {
  readonly conversationId: ConversationId;
  readonly items: readonly StreamItem[];
  readonly preserve?: boolean;
}): readonly StreamItem[] {
  const live = useMemo(() => newLineKey(items), [items]);
  const [held, setHeld] = useState<HeldLine>({
    before: live,
    conversationId,
    read: false,
  });
  const line = nextLine(held, conversationId, items, live, preserve);
  if (line !== held) {
    setHeld(line);
  }
  const before = line.before;
  return useMemo(
    () =>
      before === null || before === live
        ? items
        : keepLine(items, before, live === null),
    [before, items, live]
  );
}
