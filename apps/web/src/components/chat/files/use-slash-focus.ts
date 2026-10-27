import { type RefObject, useEffect, useEffectEvent } from "react";
import { isTypingIn } from "@/mail/keymap";

export function useSlashFocus(target: RefObject<HTMLInputElement | null>) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key !== "/" ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      (event.target instanceof HTMLElement && isTypingIn(event.target))
    ) {
      return;
    }
    event.preventDefault();
    target.current?.focus();
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
