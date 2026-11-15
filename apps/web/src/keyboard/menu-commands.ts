import type { MenuCommand } from "@avazal/schema/desktop/desktop";
import { keyGlyphs } from "@avazal/ui/lib/keyboard/key-glyphs";
import { isMac } from "@avazal/ui/lib/keyboard/platform";
import { isChordKeys } from "@/keyboard/keybindings";
import { keysOf } from "@/keyboard/keyboard-store";
import { type ShortcutId, shortcutOf } from "@/keyboard/shortcuts";

const ELECTRON_KEYS: Readonly<Record<string, string>> = {
  mod: "CmdOrCtrl",
  ctrl: "Ctrl",
  shift: "Shift",
  alt: "Alt",
  enter: "Return",
  escape: "Esc",
  backspace: "Backspace",
  tab: "Tab",
  space: "Space",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
};

const acceleratorOf = (chord: string) =>
  chord
    .split("+")
    .map((part) => ELECTRON_KEYS[part] ?? part.toUpperCase())
    .join("+");

export const menuCommand = (
  id: string,
  label: string,
  group: string,
  keys: readonly string[]
): MenuCommand => {
  const shown = keys.find(isChordKeys) ?? keys[0];
  if (shown === undefined) {
    return { id, label, group };
  }
  return isChordKeys(shown)
    ? { id, label, group, accelerator: acceleratorOf(shown) }
    : {
        id,
        label,
        group,
        hint: keyGlyphs(shown, isMac() ? "⌘" : "Ctrl").join(" "),
      };
};

export const menuCommandOf = (id: ShortcutId, group: string) =>
  menuCommand(id, shortcutOf(id).label, group, keysOf(id, true));

const APP_MENU: readonly ShortcutId[] = [
  "menu.toggle",
  "help.toggle",
  "sidebar.toggle",
  "settings.open",
  "theme.toggle",
];

export const appMenuCommands = (): readonly MenuCommand[] =>
  APP_MENU.map((id) => menuCommandOf(id, "App"));
