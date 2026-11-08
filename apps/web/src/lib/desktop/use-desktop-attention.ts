import { useEffect, useRef } from "react";
import { desktop } from "@/lib/desktop/desktop";

const NEEDS_REPLY_PATH = "/inbox?tab=needs_reply";

export const attentionCopy = (added: number) =>
  added === 1
    ? "A new email needs a reply"
    : `${added} new emails need a reply`;

export function useDesktopAttention(needsReply: number | undefined) {
  const previous = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!desktop || needsReply === undefined) {
      return;
    }
    const before = previous.current;
    previous.current = needsReply;
    if (before !== undefined && needsReply > before && !document.hasFocus()) {
      desktop
        .invoke("notify", {
          id: `mail:needs-reply:${needsReply}:${Date.now()}`,
          reason: "mail",
          delivery: "native",
          at: new Date(),
          title: "Avazal",
          body: attentionCopy(needsReply - before),
          path: NEEDS_REPLY_PATH,
          place: null,
        })
        .catch(() => undefined);
    }
  }, [needsReply]);
}
