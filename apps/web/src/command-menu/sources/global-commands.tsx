import { keyGlyphs, type ModKey } from "@avazal/ui/lib/keyboard/key-glyphs";
import {
  CalendarBlankIcon,
  ChatsCircleIcon,
  CircleHalfIcon,
  EnvelopeSimpleIcon,
  FileTextIcon,
  GearSixIcon,
  PaletteIcon,
} from "@phosphor-icons/react";
import type { ComponentType } from "react";
import { commandItem } from "@/command-menu/command-item";
import type { CommandMenuGroup } from "@/command-menu/command-menu-types";
import { AgentsIcon } from "@/components/icons/agents-icon";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";
import {
  RAIL_SPACES,
  type RailPath,
  type RailSpace,
} from "@/components/shell/rail/rail-spaces";
import { keysFor, labelFor } from "@/mail/commands/keymap";
import {
  SETTINGS_ENTRIES,
  type SettingsPath,
} from "@/settings/settings-sections";

export type GlobalPath = RailPath | SettingsPath | "/settings";

const SPACE_COMMANDS: Readonly<
  Record<
    RailSpace,
    {
      readonly icon: ComponentType<{ readonly className?: string }>;
      readonly label: string;
    }
  >
> = {
  chat: { icon: ChatsCircleIcon, label: "Go to Slack" },
  calendar: { icon: CalendarBlankIcon, label: "Go to Calendar" },
  mail: { icon: EnvelopeSimpleIcon, label: "Go to Email" },
  files: { icon: FileTextIcon, label: "Go to Files" },
  agents: { icon: AgentsIcon, label: "Go to Agents" },
};

const glyphs = (keys: string, mod: ModKey) => keyGlyphs(keys, mod).join(" ");

export const globalCommandGroups = ({
  desktop,
  go,
  mod,
  selectTheme,
  toggleTheme,
}: {
  readonly desktop: boolean;
  readonly go: (to: GlobalPath) => void;
  readonly mod: ModKey;
  readonly selectTheme: () => void;
  readonly toggleTheme: () => void;
}): readonly CommandMenuGroup[] => [
  {
    heading: "Go to",
    items: [
      ...RAIL_SPACES.map((space, index) =>
        commandItem({
          app: space.id,
          key: `space:${space.id}`,
          label: SPACE_COMMANDS[space.id].label,
          icon: <CommandMenuIcon icon={SPACE_COMMANDS[space.id].icon} />,
          hint: desktop ? glyphs(`mod+${index + 1}`, mod) : null,
          onSelect: () => go(space.to),
        })
      ),
      commandItem({
        key: "settings.open",
        label: labelFor("settings.open"),
        icon: <CommandMenuIcon icon={GearSixIcon} />,
        hint: glyphs(keysFor("settings.open"), mod),
        onSelect: () => go("/settings"),
      }),
    ],
  },
  {
    heading: "Actions",
    items: [
      commandItem({
        key: "theme.toggle",
        label: labelFor("theme.toggle"),
        icon: <CommandMenuIcon icon={CircleHalfIcon} />,
        hint: glyphs(keysFor("theme.toggle"), mod),
        onSelect: toggleTheme,
      }),
      commandItem({
        key: "theme.select",
        label: "Select theme",
        icon: <CommandMenuIcon icon={PaletteIcon} />,
        hint: null,
        keepOpen: true,
        onSelect: selectTheme,
      }),
    ],
  },
  {
    heading: "Settings",
    shown: "searching",
    items: [
      ...SETTINGS_ENTRIES.map((entry) =>
        commandItem({
          key: `settings:${entry.id}`,
          label: entry.command,
          icon: <CommandMenuIcon icon={GearSixIcon} />,
          hint: null,
          onSelect: () => go(entry.to),
        })
      ),
    ],
  },
];
