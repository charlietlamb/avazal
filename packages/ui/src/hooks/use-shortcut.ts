import { useKeymap } from "@avazal/ui/hooks/use-keymap";

const isTyping = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
};

const OVERLAY = '[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"]';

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
  useKeymap(
    (event) => {
      const metaPressed = event.metaKey || event.ctrlKey;
      if (meta !== metaPressed) {
        return false;
      }
      if (!meta && isTyping(event.target)) {
        return false;
      }
      if (!meta && key.length === 1 && insideOverlay(event.target)) {
        return false;
      }
      if (event.key.toLowerCase() !== key.toLowerCase()) {
        return false;
      }
      onTrigger();
      return true;
    },
    { capture: true, enabled: !disabled, stop: true }
  );
}

export function isMac() {
  return (
    typeof navigator !== "undefined" && navigator.userAgent.includes("Mac")
  );
}
