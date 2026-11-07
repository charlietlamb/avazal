import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useEffect, useEffectEvent } from "react";
import {
  type ChatCommandId,
  chatDesktopCommand,
  chatMenuCommands,
  isChatCommandId,
} from "@/chat/commands/chat-commands";
import { desktop } from "@/lib/desktop/desktop";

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
    return stopMenu;
  }, []);

  useKeymap(
    (event) => {
      const id = chatDesktopCommand(event);
      return id !== null && runCommand(id);
    },
    { enabled: desktop !== null, ignore: (event) => event.defaultPrevented }
  );
}
