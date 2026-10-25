import { useEffect, useEffectEvent } from "react";
import {
  type ChatCommandId,
  chatDesktopCommand,
  chatMenuCommands,
  isChatCommandId,
} from "@/chat/chat-commands";
import { desktop } from "@/lib/desktop";

export function useChatDesktopCommands(
  runCommand: (id: ChatCommandId) => boolean
) {
  const run = useEffectEvent(runCommand);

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
