import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { Button } from "@avazal/ui/components/button";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { validateChatSearch } from "@/chat/chat-view";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { TITLEBAR_BUTTON } from "@/components/tabs/tab-styles";

interface ClosedPane {
  readonly conversation: ConversationId | undefined;
  readonly profile: ExternalId | undefined;
  readonly thread: ExternalId | undefined;
}

export function ChatPaneToggle() {
  const search = validateChatSearch(useSearch({ strict: false }));
  const navigate = useNavigate();
  const [closed, setClosed] = useState<ClosedPane | null>(null);
  const open = search.thread !== undefined || search.profile !== undefined;
  const reopen =
    closed !== null && closed.conversation === search.conversation
      ? closed
      : null;
  const toggle = () => {
    if (open) {
      setClosed({
        conversation: search.conversation,
        profile: search.profile,
        thread: search.thread,
      });
      navigate({
        to: ".",
        search: (prev) => ({ ...prev, thread: undefined, profile: undefined }),
      }).catch(() => undefined);
      return;
    }
    if (reopen !== null) {
      navigate({
        to: ".",
        search: (prev) => ({
          ...prev,
          thread: reopen.thread,
          profile: reopen.profile,
        }),
      }).catch(() => undefined);
    }
  };
  return (
    <Button
      aria-label="Side pane"
      aria-pressed={open}
      className={TITLEBAR_BUTTON}
      onClick={toggle}
      size="icon-sm"
      variant="ghost"
    >
      <PaneGlyph className="size-3.75" />
    </Button>
  );
}
