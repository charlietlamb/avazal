import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { useState } from "react";
import { messageLayout } from "@/mail/message-layout";

interface Expansion {
  readonly open: ReadonlySet<string>;
  readonly unfolded: boolean;
}

const INITIAL: Expansion = { open: new Set(), unfolded: false };

const toggled = (open: ReadonlySet<string>, id: string) => {
  const next = new Set(open);
  if (!next.delete(id)) {
    next.add(id);
  }
  return next;
};

export function useMessageLayout(messages: readonly ThreadMessage[]) {
  const [expansion, setExpansion] = useState(INITIAL);
  return {
    layout: messageLayout({ messages, ...expansion }),
    toggle: (id: string) =>
      setExpansion((current) => ({
        ...current,
        open: toggled(current.open, id),
      })),
    unfold: () => setExpansion((current) => ({ ...current, unfolded: true })),
  };
}
