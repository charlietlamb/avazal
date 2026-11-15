import type { ReactNode } from "react";
import { useCommandMenuOpen } from "@/command-menu/command-menu-state";
import type { CommandMenuItem } from "@/command-menu/command-menu-types";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import { useShortcutsSheetOpen } from "@/keyboard/shortcuts-sheet-state";
import { useMailKeymap } from "@/mail/commands/use-mail-keymap";
import { RunCommandContext } from "@/mail/commands/use-run-command";
import { isMenuOverlay } from "@/mail/state/mail-ui-state";
import { useMailUiSelect } from "@/mail/state/use-mail-ui";
import { useSettingsCommands } from "@/settings/use-settings-commands";
import { useTabMenuOpen } from "@/tabs/bar/tab-menu";

const NEVER = () => false;
const NO_COMMANDS: readonly CommandMenuItem[] = [];

export function SettingsCommands({
  children,
  commands = NO_COMMANDS,
}: {
  readonly children: ReactNode;
  readonly commands?: readonly CommandMenuItem[];
}) {
  const overlay = useMailUiSelect((state) => state.overlay);
  const sheetOpen = useShortcutsSheetOpen();
  const commandMenuOpen = useCommandMenuOpen();
  const tabMenuOpen = useTabMenuOpen();
  const run = useSettingsCommands();
  useMailKeymap({
    context: {
      composing: false,
      threadOpen: false,
      menuOpen: commandMenuOpen || tabMenuOpen || isMenuOverlay(overlay),
      helpOpen: sheetOpen,
      scheduledOpen: false,
    },
    canDraft: NEVER,
    canFillGap: NEVER,
    canSend: NEVER,
    canUndo: NEVER,
    run,
  });
  useCommandSource({
    scope: "space",
    build: () =>
      commands.length === 0 ? [] : [{ heading: "Actions", items: commands }],
  });
  return <RunCommandContext value={run}>{children}</RunCommandContext>;
}
