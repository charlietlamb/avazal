import { useEffect, useRef } from "react";
import { desktop } from "@/lib/desktop";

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
    desktop.invoke("setBadge", needsReply);
    const before = previous.current;
    previous.current = needsReply;
    if (before !== undefined && needsReply > before && !document.hasFocus()) {
      desktop.invoke("notify", {
        title: "Avazal",
        body: attentionCopy(needsReply - before),
        path: NEEDS_REPLY_PATH,
      });
    }
  }, [needsReply]);
}
