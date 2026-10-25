import { useEffect } from "react";
import { toggleCommandMenu } from "@/command-menu/command-menu-state";
import { ownsItsKeys } from "@/lib/owns-its-keys";
import { keyToken } from "@/mail/keymap";

export function useCommandMenuKey() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        ownsItsKeys(event.target) ||
        keyToken(event) !== "mod+k"
      ) {
        return;
      }
      event.preventDefault();
      toggleCommandMenu();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
