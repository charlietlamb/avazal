import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useEffect, useEffectEvent } from "react";
import {
  type ChatCommandId,
  chatDesktopCommand,
  chatMenuCommands,
  isChatCommandId,
} from "@/chat/commands/chat-commands";
import { desktop } from "@/lib/desktop/desktop";
import { usePaneCommandGate } from "@/panes/use-pane-command-gate";

export function useChatDesktopCommands(
  runCommand: (id: ChatCommandId) => boolean
) {
  const gate = usePaneCommandGate();
  const run = useEffectEvent((id: ChatCommandId) => {
    if (!gate.claims(id)) {
      runCommand(id);
    }
  });
  const { ownsMenu } = gate;

  useEffect(() => {
    const bridge = desktop;
    if (bridge === null) {
      return;
    }
    if (ownsMenu) {
      bridge.invoke("setMenu", chatMenuCommands()).catch(() => undefined);
    }
    const stopMenu = bridge.on("command", (id) => {
      if (isChatCommandId(id)) {
        run(id);
      }
    });
    return stopMenu;
  }, [ownsMenu]);

  useKeymap(
    (event) => {
      const id = chatDesktopCommand(event);
      return id !== null && runCommand(id);
    },
    { enabled: desktop !== null, ignore: (event) => event.defaultPrevented }
  );
}
