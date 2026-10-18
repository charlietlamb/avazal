import { useEffect, useEffectEvent, useRef } from "react";
import { type CommandId, type KeyContext, resolveKey } from "@/mail/keymap";

const SEQUENCE_TIMEOUT_MS = 1000;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT");

export function useMailKeymap(
  context: Omit<KeyContext, "typing">,
  run: (id: CommandId) => void
) {
  const pending = useRef<string | undefined>(undefined);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const resolution = resolveKey(
      event,
      { ...context, typing: isTyping(event.target) },
      pending.current
    );
    clearTimeout(timeout.current);
    pending.current = undefined;
    if (resolution.kind === "none") {
      return;
    }
    event.preventDefault();
    if (resolution.kind === "pending") {
      pending.current = resolution.prefix;
      timeout.current = setTimeout(() => {
        pending.current = undefined;
      }, SEQUENCE_TIMEOUT_MS);
      return;
    }
    run(resolution.id);
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => {
      window.removeEventListener("keydown", listener);
      clearTimeout(timeout.current);
    };
  }, []);
}
