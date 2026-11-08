import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { useLayoutEffect, useRef, useState } from "react";
import { messageLayout } from "@/mail/email/text/message-layout";
import {
  type Anchor,
  anchorFor,
  restoreAnchor,
} from "@/mail/reader/scroll-anchor";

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

const messageSelector = (id: string) => `[data-message="${CSS.escape(id)}"]`;

export function useMessageLayout(messages: readonly ThreadMessage[]) {
  const [expansion, setExpansion] = useState(INITIAL);
  const anchor = useRef<Anchor | null>(null);

  useLayoutEffect(() => {
    const held = anchor.current;
    anchor.current = null;
    if (held) {
      restoreAnchor(document, held);
    }
  });

  return {
    layout: messageLayout({ messages, ...expansion }),
    toggle: (id: string) => {
      anchor.current = anchorFor(document, messageSelector(id));
      setExpansion((current) => ({
        ...current,
        open: toggled(current.open, id),
      }));
    },
    unfold: (firstHidden: string) => {
      const fold = anchorFor(document, messageSelector("fold"));
      anchor.current = fold && {
        ...fold,
        selector: messageSelector(firstHidden),
      };
      setExpansion((current) => ({ ...current, unfolded: true }));
    },
  };
}
