import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { keyGlyphs } from "@avazal/ui/lib/keyboard/key-glyphs";
import { KeyboardIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { commandItem } from "@/command-menu/command-item";
import { useCommandMenuOpen } from "@/command-menu/command-menu-state";
import type { CommandMenuItem } from "@/command-menu/command-menu-types";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import { ShortcutsSheet } from "@/components/mail/commands/shortcuts-sheet";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";
import { keysFor, labelFor } from "@/mail/commands/keymap";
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
  const commandMenuOpen = useCommandMenuOpen();
  const tabMenuOpen = useTabMenuOpen();
  const mod = useMetaKeyLabel();
  const run = useSettingsCommands();
  useMailKeymap({
    context: {
      composing: false,
      threadOpen: false,
      menuOpen: commandMenuOpen || tabMenuOpen || isMenuOverlay(overlay),
      helpOpen: overlay === "help",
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
    build: () => [
      {
        heading: "Actions",
        items: [
          ...commands,
          commandItem({
            key: "help.toggle",
            label: labelFor("help.toggle"),
            hint: keyGlyphs(keysFor("help.toggle"), mod).join(" "),
            icon: <CommandMenuIcon icon={KeyboardIcon} />,
            onSelect: () => run("help.toggle"),
          }),
        ],
      },
    ],
  });
  return (
    <RunCommandContext value={run}>
      {children}
      <ShortcutsSheet />
    </RunCommandContext>
  );
}
