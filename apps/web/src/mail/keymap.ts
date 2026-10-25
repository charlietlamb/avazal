import type { MenuCommand } from "@avazal/schema/desktop";

export interface KeyContext {
  readonly composing: boolean;
  readonly draftOpen: boolean;
  readonly gapPending: boolean;
  readonly helpOpen: boolean;
  readonly menuOpen: boolean;
  readonly onControl: boolean;
  readonly scheduledOpen: boolean;
  readonly sendable: boolean;
  readonly threadOpen: boolean;
  readonly typing: boolean;
  readonly undoable: boolean;
}

export interface KeyInput {
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly key: string;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

export type KeyGroup = "Navigate" | "Thread" | "Compose" | "App";

interface Binding {
  readonly desktopKeys?: string;
  readonly global?: true;
  readonly group: KeyGroup;
  readonly keys: string;
  readonly label: string;
  readonly shell?: true;
  readonly when: (context: KeyContext) => boolean;
}

const overlaid = (context: KeyContext) => context.menuOpen || context.helpOpen;

const idle = (context: KeyContext) => !(overlaid(context) || context.composing);

const reading = (context: KeyContext) => idle(context) && context.threadOpen;

const always = () => true;

const reviewingDraft = (context: KeyContext) =>
  reading(context) && context.draftOpen && !context.typing;

const reviewingScheduled = (context: KeyContext) =>
  idle(context) && context.scheduledOpen && !context.typing;

const KEYMAP = {
  "menu.close": {
    keys: "escape",
    label: "Close menu",
    group: "App",
    when: (context) => context.menuOpen,
  },
  "help.close": {
    keys: "escape",
    label: "Close shortcuts",
    group: "App",
    when: (context) => context.helpOpen && !context.menuOpen,
  },
  "compose.close": {
    keys: "escape",
    label: "Close compose",
    group: "Compose",
    when: (context) => context.composing && !overlaid(context),
  },
  "thread.close": {
    keys: "escape",
    desktopKeys: "mod+w",
    label: "Close tab",
    group: "Navigate",
    when: (context) => reading(context) && !context.typing,
  },
  "scheduled.close": {
    keys: "escape",
    label: "Back to list",
    group: "Navigate",
    when: reviewingScheduled,
  },
  "thread.next": {
    keys: "j",
    label: "Next thread",
    group: "Navigate",
    when: idle,
  },
  "thread.prev": {
    keys: "k",
    label: "Previous thread",
    group: "Navigate",
    when: idle,
  },
  "tab.next": {
    keys: "l",
    label: "Next tab",
    group: "Navigate",
    when: idle,
  },
  "tab.prev": {
    keys: "h",
    label: "Previous tab",
    group: "Navigate",
    when: idle,
  },
  "thread.open": {
    keys: "enter",
    label: "Open thread",
    group: "Navigate",
    when: (context) => idle(context) && !context.threadOpen,
  },
  "go.inbox": {
    keys: "g i",
    label: "Go to inbox",
    group: "Navigate",
    when: idle,
  },
  "go.waiting": {
    keys: "g w",
    label: "View waiting",
    group: "Navigate",
    when: idle,
  },
  "go.updates": {
    keys: "g u",
    label: "Skim updates",
    group: "Navigate",
    when: idle,
  },
  "go.other": {
    keys: "g o",
    label: "View other",
    group: "Navigate",
    when: idle,
  },
  "go.drafts": {
    keys: "g d",
    label: "Go to drafts",
    group: "Navigate",
    when: idle,
  },
  "go.scheduled": {
    keys: "g s",
    label: "Go to scheduled",
    group: "Navigate",
    when: idle,
  },
  "thread.done": {
    keys: "e",
    label: "Mark done",
    group: "Thread",
    when: idle,
  },
  "thread.read": {
    keys: "shift+i",
    label: "Mark as read",
    group: "Thread",
    when: idle,
  },
  "thread.unread": {
    keys: "shift+u",
    label: "Mark as unread",
    group: "Thread",
    when: idle,
  },
  "draft.focus": {
    keys: "r",
    label: "Reply or edit draft",
    group: "Thread",
    when: reading,
  },
  "draft.leave": {
    keys: "escape",
    label: "Leave the reply",
    group: "Thread",
    when: (context) => reading(context) && context.typing,
  },
  "thread.forward": {
    keys: "f",
    label: "Forward",
    group: "Thread",
    when: reading,
  },
  "compose.open": {
    keys: "c",
    desktopKeys: "mod+n",
    label: "Compose",
    group: "Compose",
    when: (context) => !overlaid(context),
  },
  "draft.send": {
    keys: "mod+enter",
    label: "Send",
    group: "Compose",
    when: (context) => !overlaid(context) && context.sendable,
  },
  "draft.schedule": {
    keys: "s",
    label: "Schedule",
    group: "Compose",
    when: reviewingDraft,
  },
  "draft.discard": {
    keys: "mod+backspace",
    label: "Discard draft",
    group: "Compose",
    when: reviewingDraft,
  },
  "draft.nextGap": {
    keys: "tab",
    label: "Fill the next gap",
    group: "Compose",
    when: (context) =>
      !overlaid(context) && context.typing && context.gapPending,
  },
  "scheduled.sendNow": {
    keys: "mod+enter",
    label: "Send now",
    group: "Compose",
    when: (context) =>
      !overlaid(context) && context.scheduledOpen && !context.sendable,
  },
  "scheduled.reschedule": {
    keys: "s",
    label: "Reschedule",
    group: "Compose",
    when: reviewingScheduled,
  },
  "scheduled.cancel": {
    keys: "mod+backspace",
    label: "Cancel send",
    group: "Compose",
    when: reviewingScheduled,
  },
  "send.undo": {
    keys: "z",
    label: "Undo send",
    group: "Compose",
    when: (context) => !overlaid(context) && context.undoable,
  },
  "menu.toggle": {
    keys: "mod+k",
    label: "Command menu",
    group: "App",
    when: always,
  },
  "help.toggle": {
    keys: "shift+?",
    label: "Keyboard shortcuts",
    group: "App",
    when: (context) => !context.menuOpen,
  },
  "sidebar.toggle": {
    keys: "mod+b",
    label: "Toggle sidebar",
    group: "App",
    shell: true,
    when: (context) => !context.menuOpen,
  },
  "pane.toggle": {
    keys: "mod+\\",
    label: "Toggle side pane",
    group: "App",
    when: (context) => !context.menuOpen,
  },
  "settings.open": {
    keys: "mod+,",
    label: "Settings",
    group: "App",
    when: always,
  },
  "theme.toggle": {
    keys: "t",
    label: "Toggle theme",
    group: "App",
    global: true,
    when: always,
  },
} as const satisfies Record<string, Binding>;

export type CommandId = keyof typeof KEYMAP;

type ShellCommandId = {
  [Id in CommandId]: (typeof KEYMAP)[Id] extends { readonly shell: true }
    ? Id
    : never;
}[CommandId];

export type SpaceCommandId = Exclude<CommandId, ShellCommandId>;

export const isSpaceCommandId = (id: CommandId): id is SpaceCommandId =>
  !("shell" in KEYMAP[id]);

export const keysFor = (id: CommandId) => KEYMAP[id].keys;

export const labelFor = (id: CommandId) => KEYMAP[id].label;

const ENTRIES = Object.entries(KEYMAP) as [CommandId, Binding][];

export const bindingsByGroup = (group: KeyGroup) =>
  ENTRIES.filter(([, binding]) => binding.group === group).map(
    ([id, binding]) => ({ id, keys: binding.keys, label: binding.label })
  );

const KEY_NAMES: Record<string, string> = {
  Backspace: "backspace",
  Enter: "enter",
  Tab: "tab",
  Escape: "escape",
  " ": "space",
  ArrowUp: "up",
  ArrowDown: "down",
};

export const keyToken = (input: KeyInput) => {
  const key = KEY_NAMES[input.key] ?? input.key.toLowerCase();
  const modifiers = [
    input.metaKey || input.ctrlKey ? "mod" : undefined,
    input.altKey ? "alt" : undefined,
    input.shiftKey ? "shift" : undefined,
  ].filter((modifier) => modifier !== undefined);
  return [...modifiers, key].join("+");
};

export interface FocusTarget {
  readonly closest: (selector: string) => unknown;
  readonly isContentEditable: boolean;
  readonly tagName: string;
}

const TYPEABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

const CLOSING_DIALOG = '[role="dialog"][data-closed]';

export const isTypingIn = (target: FocusTarget | null) =>
  target !== null &&
  (target.isContentEditable || TYPEABLE_TAGS.has(target.tagName)) &&
  target.closest(CLOSING_DIALOG) === null;

const allowedWhileTyping = (token: string) =>
  token.startsWith("mod+") || token === "escape" || token === "tab";

const CONTROL =
  'a[href], button, summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="option"], [role="checkbox"], [role="switch"], [role="radio"]';

export const isOnControl = (target: FocusTarget | null) =>
  target !== null &&
  target.closest(CONTROL) !== null &&
  target.closest("[data-thread]") === null;

const ACTIVATION_KEYS = new Set(["enter", "space"]);

export type Resolution =
  | { readonly kind: "command"; readonly id: CommandId }
  | { readonly kind: "pending"; readonly prefix: string }
  | { readonly kind: "none" };

const NONE: Resolution = { kind: "none" };

const matches = (binding: Binding, sequence: string, desktopKeys: boolean) =>
  binding.keys === sequence ||
  (desktopKeys && binding.desktopKeys === sequence);

export const resolveKey = (
  input: KeyInput,
  context: KeyContext,
  pending?: string,
  desktopKeys = false
): Resolution => {
  const token = keyToken(input);
  if (context.typing && !allowedWhileTyping(token)) {
    return NONE;
  }
  if (context.onControl && ACTIVATION_KEYS.has(token)) {
    return NONE;
  }
  const sequence = pending ? `${pending} ${token}` : token;
  const active = ENTRIES.filter(
    ([, binding]) => !(binding.global || binding.shell) && binding.when(context)
  );
  const match = active.find(([, binding]) =>
    matches(binding, sequence, desktopKeys)
  );
  if (match) {
    return { kind: "command", id: match[0] };
  }
  const continues = active.some(([, binding]) =>
    binding.keys.startsWith(`${sequence} `)
  );
  return continues ? { kind: "pending", prefix: sequence } : NONE;
};

export const isCommandId = (id: string): id is CommandId => id in KEYMAP;

export const shellCommandFor = (input: KeyInput): ShellCommandId | null => {
  const token = keyToken(input);
  for (const [id, binding] of ENTRIES) {
    if (!isSpaceCommandId(id) && binding.keys === token) {
      return id;
    }
  }
  return null;
};

export const runsIn = (id: CommandId, context: KeyContext) =>
  KEYMAP[id].when(context);

const ELECTRON_KEYS: Record<string, string> = {
  mod: "CmdOrCtrl",
  shift: "Shift",
  alt: "Alt",
  enter: "Return",
  escape: "Esc",
  backspace: "Backspace",
  tab: "Tab",
};

const MENU_HIDDEN = new Set<CommandId>([
  "menu.close",
  "help.close",
  "compose.close",
  "draft.leave",
  "scheduled.close",
  "draft.nextGap",
  "scheduled.sendNow",
  "scheduled.reschedule",
  "scheduled.cancel",
]);

export const acceleratorOf = (chord: string) =>
  chord
    .split("+")
    .map((part) => ELECTRON_KEYS[part] ?? part.toUpperCase())
    .join("+");

export const menuCommandOf = (id: CommandId): MenuCommand => {
  const binding: Binding = KEYMAP[id];
  const keys = binding.desktopKeys ?? binding.keys;
  return keys.includes(" ")
    ? {
        id,
        label: binding.label,
        group: binding.group,
        hint: keys.toUpperCase(),
      }
    : {
        id,
        label: binding.label,
        group: binding.group,
        accelerator: acceleratorOf(keys),
      };
};

export const menuCommands = (): readonly MenuCommand[] =>
  ENTRIES.filter(([id]) => !MENU_HIDDEN.has(id)).map(([id]) =>
    menuCommandOf(id)
  );

export type ModKey = "⌘" | "Ctrl";

const GLYPHS: Record<string, string> = {
  backspace: "⌫",
  enter: "↵",
  escape: "Esc",
  shift: "⇧",
  tab: "Tab",
};

const SPOKEN: Record<string, string> = {
  backspace: "Backspace",
  enter: "Enter",
  tab: "Tab",
  escape: "Escape",
  shift: "Shift",
  ",": "Comma",
  "\\": "Backslash",
  "?": "Question mark",
};

const LETTER = /^[a-z]$/;

const chordParts = (chord: string) => {
  const parts = chord.split("+");
  const key = parts.at(-1) ?? "";
  const modifiers = parts
    .slice(0, -1)
    .filter((modifier) => modifier !== "shift" || LETTER.test(key));
  return [...modifiers, key];
};

const chordGlyph = (chord: string, mod: ModKey) => {
  const glyphs = chordParts(chord).map((part) =>
    part === "mod" ? mod : (GLYPHS[part] ?? part.toUpperCase())
  );
  return glyphs.join(mod === "⌘" ? "" : " ");
};

export const keyGlyphs = (keys: string, mod: ModKey): readonly string[] =>
  keys.split(" ").map((chord) => chordGlyph(chord, mod));

const chordSpeech = (chord: string, mod: ModKey) =>
  chordParts(chord)
    .map((part) => {
      if (part === "mod") {
        return mod === "⌘" ? "Command" : "Control";
      }
      return SPOKEN[part] ?? part.toUpperCase();
    })
    .join(" ");

export const keySpeech = (keys: string, mod: ModKey) =>
  keys
    .split(" ")
    .map((chord) => chordSpeech(chord, mod))
    .join(" then ");
