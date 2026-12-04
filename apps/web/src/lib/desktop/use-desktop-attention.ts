import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { useEffect, useRef } from "react";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { desktop } from "@/lib/desktop/desktop";

const NEEDS_REPLY_PATH = `${WORKSPACE_PATHS.inbox}?tab=needs_reply`;

export const attentionCopy = (added: number) =>
  added === 1
    ? "A new email needs a reply"
    : `${added} new emails need a reply`;

export const shouldAlert = ({
  before,
  enabled,
  focused,
  needsReply,
}: {
  readonly before: number | undefined;
  readonly enabled: boolean;
  readonly focused: boolean;
  readonly needsReply: number;
}) => enabled && before !== undefined && needsReply > before && !focused;

export function useDesktopAttention(needsReply: number | undefined) {
  const { desktop: enabled, inApp } =
    useChatPreferences().preferences.notices.mail;
  const previous = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!desktop || needsReply === undefined) {
      return;
    }
    const before = previous.current;
    previous.current = needsReply;
    if (
      before !== undefined &&
      shouldAlert({ before, enabled, focused: document.hasFocus(), needsReply })
    ) {
      desktop
        .invoke("notify", {
          id: `mail:needs-reply:${needsReply}:${Date.now()}`,
          reason: "mail",
          delivery: "native",
          inApp,
          at: new Date(),
          title: "Avazal",
          body: attentionCopy(needsReply - before),
          path: NEEDS_REPLY_PATH,
          place: null,
        })
        .catch(() => undefined);
    }
  }, [needsReply, enabled, inApp]);
}
