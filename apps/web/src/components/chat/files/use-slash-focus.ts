import { useKeymap } from "@avazal/ui/hooks/use-keymap";
import { isTypingIn } from "@avazal/ui/lib/key-chord";
import type { RefObject } from "react";

export function useSlashFocus(target: RefObject<HTMLInputElement | null>) {
  useKeymap((event) => {
    if (
      event.key !== "/" ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      (event.target instanceof HTMLElement && isTypingIn(event.target))
    ) {
      return false;
    }
    target.current?.focus();
    return true;
  });
}
