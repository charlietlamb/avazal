import type { Keybindings } from "@avazal/schema/chat/messages/saved";
import {
  RAIL_TILES,
  spaceShortcutOf,
} from "@/components/shell/rail/rail-spaces";
import {
  SHORTCUT_IDS,
  type ShortcutId,
  type ShortcutSection,
  shortcutOf,
} from "@/keyboard/shortcuts";

export type SpaceOrder = readonly ShortcutId[];

const ALL_SPACES: SpaceOrder = RAIL_TILES.map(({ id }) => spaceShortcutOf(id));

export interface KeyboardSettings {
  readonly overrides: Keybindings;
  readonly singleKeys: boolean;
  readonly spaces: SpaceOrder;
}

export const DEFAULT_KEYBOARD: KeyboardSettings = {
  overrides: {},
  singleKeys: true,
  spaces: ALL_SPACES,
};

const CHORD_MODIFIERS = new Set(["mod", "ctrl", "alt"]);

const chordsOf = (keys: string) => keys.split(" ");

const partsOf = (chord: string) => {
  const parts = chord.split("+");
  return { key: parts.at(-1) ?? "", modifiers: parts.slice(0, -1) };
};

const isChord = (chord: string) =>
  partsOf(chord).modifiers.some((modifier) => CHORD_MODIFIERS.has(modifier));

export const isChordKeys = (keys: string) =>
  !keys.includes(" ") && isChord(keys);

export const isSingleKey = (keys: string) =>
  chordsOf(keys).some(
    (chord) => partsOf(chord).key.length === 1 && !isChord(chord)
  );

const CARET_MOVE = /^(?:mod|alt)\+(?:shift\+)?(?:left|right|up|down)$/;

export const reachesWhileTyping = (token: string) =>
  (isChord(token) && !CARET_MOVE.test(token)) ||
  token === "escape" ||
  token === "tab";

const BROWSER_KEYS = new Set([
  "mod+t",
  "mod+w",
  "mod+n",
  "mod+shift+t",
  "mod+shift+n",
  ...["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => `mod+${n}`),
]);

export const isBrowserKey = (keys: string) => BROWSER_KEYS.has(keys);

const spaceKeysOf = (id: ShortcutId, spaces: SpaceOrder) => {
  const slot = spaces.indexOf(id);
  return slot === -1 || slot > 8 ? [] : [`mod+${slot + 1}`];
};

export const defaultKeysOf = (
  id: ShortcutId,
  spaces: SpaceOrder = ALL_SPACES
): readonly string[] => {
  const { keys, desktopKeys = [] } = shortcutOf(id);
  return [...keys, ...desktopKeys, ...spaceKeysOf(id, spaces)];
};

export const configuredKeysOf = (
  id: ShortcutId,
  overrides: Keybindings,
  spaces: SpaceOrder = ALL_SPACES
): readonly string[] => {
  const { follows } = shortcutOf(id);
  if (follows !== undefined) {
    return configuredKeysOf(follows as ShortcutId, overrides, spaces);
  }
  return overrides[id] ?? defaultKeysOf(id, spaces);
};

export const isEdited = (id: ShortcutId, overrides: Keybindings) =>
  overrides[id] !== undefined;

export const activeKeysOf = (
  id: ShortcutId,
  settings: KeyboardSettings,
  onDesktop: boolean
) =>
  configuredKeysOf(id, settings.overrides, settings.spaces).filter(
    (keys) =>
      (onDesktop || !isBrowserKey(keys)) &&
      (settings.singleKeys || !isSingleKey(keys))
  );

const sameKeys = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((keys, index) => keys === b[index]);

export const withKeys = (
  overrides: Keybindings,
  id: ShortcutId,
  keys: readonly string[],
  spaces: SpaceOrder = ALL_SPACES
): Keybindings => {
  const { [id]: _replaced, ...rest } = overrides;
  return sameKeys(keys, defaultKeysOf(id, spaces))
    ? rest
    : { ...rest, [id]: keys };
};

export const keysAfter = (
  current: readonly string[],
  keys: string,
  replacing: string | null
) => {
  if (keys === replacing) {
    return current;
  }
  const kept = current.filter((taken) => taken !== keys);
  return replacing === null
    ? [...kept, keys]
    : kept.map((taken) => (taken === replacing ? keys : taken));
};

const overlaps = (a: string, b: string) =>
  a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `);

const WINDOW_WIDE: ReadonlySet<ShortcutSection> = new Set([
  "General",
  "Navigation",
  "Tabs and panes",
]);

const sharePlace = (a: ShortcutId, b: ShortcutId) => {
  const first = shortcutOf(a).section;
  const second = shortcutOf(b).section;
  return first === second || WINDOW_WIDE.has(first) || WINDOW_WIDE.has(second);
};

export const conflictOf = (
  id: ShortcutId,
  keys: string,
  overrides: Keybindings,
  spaces: SpaceOrder = ALL_SPACES
): ShortcutId | null =>
  SHORTCUT_IDS.find(
    (other) =>
      other !== id &&
      shortcutOf(other).hidden === undefined &&
      sharePlace(id, other) &&
      configuredKeysOf(other, overrides, spaces).some((taken) =>
        overlaps(taken, keys)
      )
  ) ?? null;

export const withoutConflict = (
  overrides: Keybindings,
  other: ShortcutId,
  keys: string,
  spaces: SpaceOrder = ALL_SPACES
) =>
  withKeys(
    overrides,
    other,
    configuredKeysOf(other, overrides, spaces).filter(
      (taken) => !overlaps(taken, keys)
    ),
    spaces
  );

const RESERVED: Readonly<Record<string, string>> = {
  "mod+q": "quits the app",
  "mod+h": "hides the app",
  "mod+m": "minimizes the window",
  "mod+c": "copies",
  "mod+v": "pastes",
  "mod+x": "cuts",
  "mod+a": "selects everything",
  "mod+z": "undoes",
  tab: "moves focus",
  "shift+tab": "moves focus",
  escape: "closes and cancels",
  enter: "presses buttons",
};

export const reservedReason = (keys: string) =>
  RESERVED[chordsOf(keys)[0] ?? ""] ?? null;

export type KeyMatch<Id extends string> =
  | { readonly kind: "command"; readonly id: Id }
  | { readonly kind: "pending"; readonly prefix: string }
  | { readonly kind: "none" };

export const matchKeys = <Id extends string>(
  sequence: string,
  ids: readonly Id[],
  keysFor: (id: Id) => readonly string[]
): KeyMatch<Id> => {
  const id = ids.find((candidate) => keysFor(candidate).includes(sequence));
  if (id !== undefined) {
    return { kind: "command", id };
  }
  const continues = ids.some((candidate) =>
    keysFor(candidate).some((keys) => keys.startsWith(`${sequence} `))
  );
  return continues ? { kind: "pending", prefix: sequence } : { kind: "none" };
};
