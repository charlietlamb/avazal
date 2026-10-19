import type { ReactNode } from "react";
import { ShortcutsSheet } from "@/components/mail/shortcuts-sheet";
import { useMailKeymap } from "@/mail/use-mail-keymap";
import { useMailUiSelect } from "@/mail/use-mail-ui";
import { RunCommandContext } from "@/mail/use-run-command";
import { useSettingsCommands } from "@/settings/use-settings-commands";

const NEVER = () => false;

export function SettingsCommands({
  children,
}: {
  readonly children: ReactNode;
}) {
  const overlay = useMailUiSelect((state) => state.overlay);
  const run = useSettingsCommands();
  useMailKeymap({
    context: {
      composing: false,
      threadOpen: false,
      menuOpen: overlay === "menu",
      helpOpen: overlay === "help",
    },
    canSend: NEVER,
    canUndo: NEVER,
    run,
  });
  return (
    <RunCommandContext value={run}>
      {children}
      <ShortcutsSheet />
    </RunCommandContext>
  );
}
