import { keyGlyphs, type ModKey } from "@avazal/ui/lib/keyboard/key-glyphs";
import { activeKeysOf, type KeyboardSettings } from "@/keyboard/keybindings";
import { sectionsFrom } from "@/keyboard/shortcut-filter";
import {
  listedShortcuts,
  type ShortcutSection,
  shortcutOf,
} from "@/keyboard/shortcuts";

interface SheetContext {
  readonly mod: ModKey;
  readonly needle: string;
  readonly onDesktop: boolean;
  readonly settings: KeyboardSettings;
}

const matches = (
  label: string,
  keys: readonly string[],
  context: SheetContext
) =>
  label.toLowerCase().includes(context.needle) ||
  keys.some(
    (sequence) =>
      sequence.includes(context.needle) ||
      keyGlyphs(sequence, context.mod)
        .join("")
        .toLowerCase()
        .includes(context.needle)
  );

const rowsOf = (section: ShortcutSection, context: SheetContext) =>
  listedShortcuts(section)
    .filter(
      (id) => context.onDesktop || shortcutOf(id).desktopOnly === undefined
    )
    .map((id) => ({
      id,
      label: shortcutOf(id).label,
      keys: activeKeysOf(id, context.settings, context.onDesktop),
    }))
    .filter(
      ({ keys, label }) => keys.length > 0 && matches(label, keys, context)
    );

export type SheetRow = ReturnType<typeof rowsOf>[number];

export const sheetSections = (here: ShortcutSection, context: SheetContext) =>
  sectionsFrom(here)
    .map((section) => ({ section, rows: rowsOf(section, context) }))
    .filter(({ rows }) => rows.length > 0);
