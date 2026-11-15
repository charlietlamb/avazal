import { useEffect, useEffectEvent } from "react";
import {
  type ChatCommandId,
  chatMenuCommands,
  isChatCommandId,
} from "@/chat/commands/chat-commands";
import { useKeyboardSettings } from "@/keyboard/keyboard-store";
import { useCommandKeys } from "@/keyboard/use-command-keys";
import { desktop } from "@/lib/desktop/desktop";
import { usePaneCommandGate } from "@/panes/use-pane-command-gate";

export function useChatDesktopCommands(
  runCommand: (id: ChatCommandId) => boolean
) {
  const gate = usePaneCommandGate();
  const keyboard = useKeyboardSettings();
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
    return bridge.on("command", (id) => {
      if (isChatCommandId(id)) {
        run(id);
      }
    });
  }, [ownsMenu, keyboard]);

  useCommandKeys(
    {
      "tabs.close": () => runCommand("chat.closeTab"),
      "chat.newMessage": () => runCommand("chat.newMessage"),
    },
    { enabled: desktop !== null, ignore: (event) => event.defaultPrevented }
  );
}
