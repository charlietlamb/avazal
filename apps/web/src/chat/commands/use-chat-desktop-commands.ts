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
    if (ownsMenu) {
      desktop?.invoke("setMenu", chatMenuCommands()).catch(() => undefined);
    }
  }, [ownsMenu, keyboard]);

  useEffect(() => {
    const unsubscribe = desktop?.on("command", (id) => {
      if (isChatCommandId(id)) {
        run(id);
      }
    });
    return () => unsubscribe?.();
  }, []);

  useCommandKeys(
    {
      "tabs.close": () => runCommand("chat.closeTab"),
      "chat.newMessage": () => runCommand("chat.newMessage"),
    },
    { enabled: desktop !== null, ignore: (event) => event.defaultPrevented }
  );
}
