import {
  type KeymapOptions,
  useKeymap,
} from "@avazal/ui/hooks/keyboard/use-keymap";
import {
  isTypingIn,
  keyToken,
  MODIFIER_KEYS,
} from "@avazal/ui/lib/keyboard/key-chord";
import { awaitSecondKey, prefixFor } from "@/keyboard/key-sequence";
import { matchKeys, reachesWhileTyping } from "@/keyboard/keybindings";
import { keysOf, recordingKeys } from "@/keyboard/keyboard-store";
import type { ShortcutId } from "@/keyboard/shortcuts";

export type CommandHandlers = Partial<
  Record<ShortcutId, () => boolean | undefined>
>;

const typingAt = (target: EventTarget | null) =>
  target instanceof HTMLElement && isTypingIn(target);

export function useCommandKeys(
  handlers: CommandHandlers,
  options: KeymapOptions = {}
) {
  useKeymap((event) => {
    if (recordingKeys() || MODIFIER_KEYS.has(event.key)) {
      return false;
    }
    const token = keyToken(event);
    const prefix = prefixFor(event);
    if (typingAt(event.target) && !reachesWhileTyping(token)) {
      return false;
    }
    const match = matchKeys(
      prefix === undefined ? token : `${prefix} ${token}`,
      Object.keys(handlers) as ShortcutId[],
      keysOf
    );
    if (match.kind === "pending") {
      awaitSecondKey(match.prefix);
      return false;
    }
    return match.kind === "command" && handlers[match.id]?.() !== false;
  }, options);
}

const OVERLAY =
  '[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"]';

export const inOverlay = ({ target }: KeyboardEvent) =>
  target instanceof Element && target.closest(OVERLAY) !== null;

export function useShortcutCommand(
  id: ShortcutId,
  run: () => void,
  {
    anyPane = false,
    disabled = false,
  }: { readonly anyPane?: boolean; readonly disabled?: boolean } = {}
) {
  useCommandKeys(
    {
      [id]: () => {
        run();
        return true;
      },
    },
    {
      anyPane,
      capture: true,
      enabled: !disabled,
      ignore: inOverlay,
      stop: true,
    }
  );
}
