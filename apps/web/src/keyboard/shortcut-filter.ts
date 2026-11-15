import type { Keybindings } from "@avazal/schema/chat/messages/saved";
import {
  configuredKeysOf,
  isBrowserKey,
  isEdited,
} from "@/keyboard/keybindings";
import {
  listedShortcuts,
  SHORTCUT_SECTIONS,
  type ShortcutId,
  type ShortcutSection,
  shortcutOf,
} from "@/keyboard/shortcuts";

export interface ShortcutFilter {
  readonly edited: boolean;
  readonly keys: string | null;
  readonly query: string;
}

export const NO_FILTER: ShortcutFilter = {
  edited: false,
  keys: null,
  query: "",
};

export const shownKeysOf = (
  id: ShortcutId,
  overrides: Keybindings,
  onDesktop: boolean
) =>
  configuredKeysOf(id, overrides).filter(
    (keys) =>
      onDesktop ||
      shortcutOf(id).desktopOnly !== undefined ||
      !isBrowserKey(keys)
  );

const startsWithKeys = (keys: string, pressed: string) =>
  keys === pressed || keys.startsWith(`${pressed} `);

const passesFilter = (
  id: ShortcutId,
  filter: ShortcutFilter,
  overrides: Keybindings
) => {
  if (filter.edited && !isEdited(id, overrides)) {
    return false;
  }
  if (filter.keys !== null) {
    const { keys } = filter;
    if (keys === "") {
      return true;
    }
    return configuredKeysOf(id, overrides).some((taken) =>
      startsWithKeys(taken, keys)
    );
  }
  return shortcutOf(id)
    .label.toLowerCase()
    .includes(filter.query.trim().toLowerCase());
};

export const filteredSections = (
  filter: ShortcutFilter,
  overrides: Keybindings
) =>
  SHORTCUT_SECTIONS.map((section) => ({
    section,
    ids: listedShortcuts(section).filter((id) =>
      passesFilter(id, filter, overrides)
    ),
  })).filter(({ ids }) => ids.length > 0);

const SPACE_SECTIONS: readonly (readonly [string, ShortcutSection])[] = [
  ["/chat", "Chat"],
  ["/agents", "Agents"],
  ["/settings", "General"],
  ["/calendar", "Calendar"],
  ["/files", "General"],
];

export const sectionAt = (pathname: string): ShortcutSection =>
  SPACE_SECTIONS.find(([path]) => pathname.startsWith(path))?.[1] ?? "Mail";

export const sectionsFrom = (
  first: ShortcutSection
): readonly ShortcutSection[] => [
  first,
  ...SHORTCUT_SECTIONS.filter((section) => section !== first),
];
