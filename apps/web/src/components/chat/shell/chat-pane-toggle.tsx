import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { validateChatSearch } from "@/chat/search/chat-search";
import { PaneGlyph } from "@/components/tabs/tab-icons";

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
    <IconButton
      aria-label="Side pane"
      aria-pressed={open}
      look="titlebar"
      onClick={toggle}
    >
      <PaneGlyph className="size-3.75" />
    </IconButton>
  );
}
