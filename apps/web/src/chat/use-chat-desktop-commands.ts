import type { ConversationId } from "@avazal/schema/chat-ids";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import {
  type ChatCommandId,
  chatCommandView,
  chatDesktopCommand,
  chatMenuCommands,
  isChatCommandId,
} from "@/chat/chat-commands";
import { patchChatSearch } from "@/chat/chat-view";
import { useCloseChatTab } from "@/chat/use-close-chat-tab";
import { openNewMessage } from "@/components/chat/new-message/new-message-store";
import { desktop } from "@/lib/desktop";

export function useChatDesktopCommands({
  activeId,
  onClose,
  tabs,
}: {
  readonly activeId: ConversationId | null;
  readonly onClose: (id: ConversationId) => void;
  readonly tabs: readonly ConversationId[];
}) {
  const navigate = useNavigate();
  const closeTab = useCloseChatTab({ activeId, onClose, tabs });

  const run = useEffectEvent((id: ChatCommandId): boolean => {
    const view = chatCommandView(id);
    if (view !== null) {
      navigate({ to: ".", search: patchChatSearch(view) }).catch(
        () => undefined
      );
      return true;
    }
    switch (id) {
      case "chat.closeTab":
        if (activeId === null) {
          return false;
        }
        closeTab(activeId);
        return true;
      case "chat.newMessage":
        openNewMessage();
        return true;
      case "settings.open":
        navigate({ to: "/settings" }).catch(() => undefined);
        return true;
      default:
        return false;
    }
  });

  useEffect(() => {
    const bridge = desktop;
    if (bridge === null) {
      return;
    }
    bridge.invoke("setMenu", chatMenuCommands()).catch(() => undefined);
    const stopMenu = bridge.on("command", (id) => {
      if (isChatCommandId(id)) {
        run(id);
      }
    });
    const onKeyDown = (event: KeyboardEvent) => {
      const id = event.defaultPrevented ? null : chatDesktopCommand(event);
      if (id !== null && run(id)) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      stopMenu();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
}
