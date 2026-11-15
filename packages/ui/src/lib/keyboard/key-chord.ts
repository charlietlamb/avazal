import { isMac } from "@avazal/ui/lib/keyboard/platform";

export interface KeyInput {
  readonly altKey: boolean;
  readonly code?: string;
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
  ArrowLeft: "left",
  ArrowRight: "right",
};

const PHYSICAL = /^(?:Key([A-Z])|Digit(\d))$/;

const BRACKETS: Record<string, string> = {
  BracketLeft: "[",
  BracketRight: "]",
};

const keyName = (input: KeyInput) => {
  const bracket = BRACKETS[input.code ?? ""];
  if (bracket !== undefined) {
    return bracket;
  }
  const physical = input.altKey ? PHYSICAL.exec(input.code ?? "") : null;
  if (physical) {
    return (physical[1] ?? physical[2] ?? "").toLowerCase();
  }
  return KEY_NAMES[input.key] ?? input.key.toLowerCase();
};

export const keyToken = (input: KeyInput, apple = isMac()) => {
  const modifiers = [
    input.metaKey || (input.ctrlKey && !apple) ? "mod" : undefined,
    input.ctrlKey && apple ? "ctrl" : undefined,
    input.altKey ? "alt" : undefined,
    input.shiftKey ? "shift" : undefined,
  ].filter((modifier) => modifier !== undefined);
  return [...modifiers, keyName(input)].join("+");
};

export const MODIFIER_KEYS = new Set(["Meta", "Control", "Alt", "Shift"]);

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

type ChordMap = Readonly<Record<string, () => boolean>>;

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
