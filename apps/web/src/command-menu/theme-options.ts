import { matchesWords } from "@avazal/schema/match";
import {
  BASE_THEMES,
  CUSTOM_THEMES,
  type ThemeMode,
} from "@avazal/ui/lib/theme/theme-list";
import type { ThemeChoice } from "@avazal/ui/lib/theme/themes";

interface ThemeOption {
  readonly label: string;
  readonly mode?: ThemeMode;
  readonly value: ThemeChoice;
}

interface ThemeOptionGroup {
  readonly heading: string | null;
  readonly options: readonly ThemeOption[];
}

const toOption = ({
  id,
  label,
  mode,
}: {
  readonly id: ThemeChoice;
  readonly label: string;
  readonly mode: ThemeMode;
}): ThemeOption => ({ label, mode, value: id });

const customOptions = (mode: ThemeMode) =>
  CUSTOM_THEMES.filter((theme) => theme.mode === mode).map(toOption);

const GROUPS: readonly ThemeOptionGroup[] = [
  {
    heading: null,
    options: [
      { label: "System", value: "system" },
      ...BASE_THEMES.map(toOption),
    ],
  },
  { heading: "Dark themes", options: customOptions("dark") },
  { heading: "Light themes", options: customOptions("light") },
];

export const themeOptionGroups = (query: string) =>
  GROUPS.map((group) => ({
    ...group,
    options: group.options.filter((option) =>
      matchesWords(query, option.label, option.mode)
    ),
  })).filter((group) => group.options.length > 0);

export const firstThemeOption = (query: string) =>
  themeOptionGroups(query)[0]?.options[0];
