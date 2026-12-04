import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import type { ModKey } from "@avazal/ui/lib/keyboard/key-glyphs";
import {
  CircleHalfIcon,
  GearSixIcon,
  KeyboardIcon,
  PaletteIcon,
} from "@phosphor-icons/react";
import { commandItem } from "@/command-menu/command-item";
import {
  type CommandMenuAppIcon,
  commandMenuAppIcon,
} from "@/command-menu/command-menu-apps";
import type { CommandMenuGroup } from "@/command-menu/command-menu-types";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";
import {
  RAIL_SPACES,
  type RailPath,
} from "@/components/shell/rail/rail-spaces";
import { hintOf } from "@/keyboard/keyboard-store";
import { type ShortcutId, shortcutOf } from "@/keyboard/shortcuts";
import {
  SETTINGS_ENTRIES,
  type SettingsPath,
  settingsEntryShown,
} from "@/settings/settings-sections";
import {
  appShown,
  type FeatureSwitches,
} from "@/workspace-features/use-workspace-features";

export type GlobalPath =
  | RailPath
  | SettingsPath
  | typeof WORKSPACE_PATHS.settings;

const shortcutItem = (
  id: ShortcutId,
  mod: ModKey,
  icon: CommandMenuAppIcon,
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
  features,
  go,
  mod,
  selectTheme,
  toggleTheme,
}: {
  readonly features: FeatureSwitches;
  readonly go: (to: GlobalPath) => void;
  readonly mod: ModKey;
  readonly selectTheme: () => void;
  readonly toggleTheme: () => void;
}): readonly CommandMenuGroup[] => [
  {
    heading: "Go to",
    items: [
      ...RAIL_SPACES.filter((space) => appShown(features, space.id)).map(
        (space) => ({
          ...shortcutItem(
            `go.${space.id}`,
            mod,
            commandMenuAppIcon(space.id),
            () => go(space.to)
          ),
          app: space.id,
          key: `space:${space.id}`,
        })
      ),
      shortcutItem("settings.open", mod, GearSixIcon, () =>
        go(WORKSPACE_PATHS.settings)
      ),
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
      shortcutItem("help.toggle", mod, KeyboardIcon, () =>
        go(WORKSPACE_PATHS.keyboard)
      ),
    ],
  },
  {
    heading: "Settings",
    shown: "searching",
    items: [
      ...SETTINGS_ENTRIES.filter((entry) =>
        settingsEntryShown(entry, features)
      ).map((entry) =>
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
