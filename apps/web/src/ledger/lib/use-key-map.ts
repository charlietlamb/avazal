import { useEffect, useEffectEvent } from "react";

export type KeyMap = Readonly<Record<string, (() => void) | undefined>>;

const TYPING = "input, textarea, select, [contenteditable='true']";

const chordOf = (event: KeyboardEvent) =>
  `${event.metaKey || event.ctrlKey ? "mod+" : ""}${event.key.toLowerCase()}`;

const typing = (event: KeyboardEvent) =>
  event.target instanceof Element && event.target.closest(TYPING) !== null;

export function useKeyMap(keys: KeyMap) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const run = keys[chordOf(event)];
    if (
      run === undefined ||
      event.altKey ||
      event.shiftKey ||
      event.defaultPrevented
    ) {
      return;
    }
    if (typing(event)) {
      return;
    }
    event.preventDefault();
    run();
  });
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
