import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { isTypingIn } from "@avazal/ui/lib/keyboard/key-chord";

const OVERLAY = '[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"]';

const typingIn = (target: EventTarget | null) =>
  target instanceof HTMLElement && isTypingIn(target);

const insideOverlay = (target: EventTarget | null) =>
  target instanceof Element && target.closest(OVERLAY) !== null;

interface UseShortcutOptions {
  disabled?: boolean;
  meta?: boolean;
  onTrigger: () => void;
}

export function useShortcut(
  key: string,
  { meta = false, disabled = false, onTrigger }: UseShortcutOptions
) {
  const token = key.toLowerCase();
  useKeymap(
    {
      [meta ? `mod+${token}` : token]: () => {
        onTrigger();
        return true;
      },
    },
    {
      capture: true,
      enabled: !disabled,
      ignore: ({ target }) =>
        !meta &&
        (typingIn(target) || (key.length === 1 && insideOverlay(target))),
      stop: true,
    }
  );
}
