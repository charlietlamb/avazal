import { type RefObject, useEffect } from "react";
import type { DemoControls } from "./use-demo-controls";

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA"].includes(target.tagName));

export const useDemoKeys = (
  root: RefObject<HTMLElement | null>,
  { actions }: DemoControls
) => {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const inside =
        event.target instanceof Node && root.current?.contains(event.target);
      if (
        !inside ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isTyping(event.target)
      ) {
        return;
      }
      const action = { n: actions.next, p: actions.toggle }[
        event.key.toLowerCase()
      ];
      if (action !== undefined) {
        event.preventDefault();
        action();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [root, actions]);
};
