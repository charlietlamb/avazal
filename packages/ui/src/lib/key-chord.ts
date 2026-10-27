export interface KeyInput {
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly key: string;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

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

export interface KeyEvent extends KeyInput {
  readonly defaultPrevented: boolean;
  readonly preventDefault: () => void;
  readonly stopPropagation: () => void;
  readonly target: EventTarget | null;
}

export type KeyHandler<Event extends KeyEvent = KeyboardEvent> = (
  event: Event
) => boolean;

export type ChordMap = Readonly<Record<string, () => boolean>>;

export type Keymap<Event extends KeyEvent = KeyboardEvent> =
  | KeyHandler<Event>
  | ChordMap;

export interface KeyListenerOptions<Event extends KeyEvent = KeyboardEvent> {
  readonly ignore?: (event: Event) => boolean;
  readonly stop?: boolean;
}

const handlerOf = <Event extends KeyEvent>(
  keymap: Keymap<Event>
): KeyHandler<Event> =>
  typeof keymap === "function"
    ? keymap
    : (event) => keymap[keyToken(event)]?.() ?? false;

export const keyListener =
  <Event extends KeyEvent>(
    keymap: Keymap<Event>,
    { ignore, stop = false }: KeyListenerOptions<Event> = {}
  ) =>
  (event: Event) => {
    if (ignore?.(event) || !handlerOf(keymap)(event)) {
      return;
    }
    event.preventDefault();
    if (stop) {
      event.stopPropagation();
    }
  };
