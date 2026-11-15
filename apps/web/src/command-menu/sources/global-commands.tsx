import type { ModKey } from "@avazal/ui/lib/keyboard/key-glyphs";
import {
  CalendarBlankIcon,
  ChatsCircleIcon,
  CircleHalfIcon,
  EnvelopeSimpleIcon,
  FileTextIcon,
  GearSixIcon,
  KeyboardIcon,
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
import { hintOf } from "@/keyboard/keyboard-store";
import { type ShortcutId, shortcutOf } from "@/keyboard/shortcuts";
import {
  SETTINGS_ENTRIES,
  type SettingsPath,
} from "@/settings/settings-sections";

export type GlobalPath = RailPath | SettingsPath | "/settings";

type Icon = ComponentType<{ readonly className?: string }>;

const SPACE_ICONS: Readonly<Record<RailSpace, Icon>> = {
  chat: ChatsCircleIcon,
  calendar: CalendarBlankIcon,
  mail: EnvelopeSimpleIcon,
  files: FileTextIcon,
  agents: AgentsIcon,
};

const shortcutItem = (
  id: ShortcutId,
  mod: ModKey,
  icon: Icon,
  onSelect: () => void
) =>
  commandItem({
    key: id,
    label: shortcutOf(id).label,
    icon: <CommandMenuIcon icon={icon} />,
    hint: hintOf(id, mod),
    onSelect,
  });

export const globalCommandGroups = ({
  go,
  mod,
  openShortcuts,
  selectTheme,
  toggleTheme,
}: {
  readonly go: (to: GlobalPath) => void;
  readonly mod: ModKey;
  readonly openShortcuts: () => void;
  readonly selectTheme: () => void;
  readonly toggleTheme: () => void;
}): readonly CommandMenuGroup[] => [
  {
    heading: "Go to",
    items: [
      ...RAIL_SPACES.map((space) => ({
        ...shortcutItem(`go.${space.id}`, mod, SPACE_ICONS[space.id], () =>
          go(space.to)
        ),
        app: space.id,
        key: `space:${space.id}`,
      })),
      shortcutItem("settings.open", mod, GearSixIcon, () => go("/settings")),
    ],
  },
  {
    heading: "Actions",
    items: [
      shortcutItem("theme.toggle", mod, CircleHalfIcon, toggleTheme),
      commandItem({
        key: "theme.select",
        label: "Select theme",
        icon: <CommandMenuIcon icon={PaletteIcon} />,
        hint: null,
        keepOpen: true,
        onSelect: selectTheme,
      }),
      shortcutItem("help.toggle", mod, KeyboardIcon, openShortcuts),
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
