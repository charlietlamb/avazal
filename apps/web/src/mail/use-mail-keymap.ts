import { useEffect, useEffectEvent, useRef } from "react";
import {
  type CommandId,
  isTypingIn,
  type KeyContext,
  resolveKey,
} from "@/mail/keymap";

const SEQUENCE_TIMEOUT_MS = 1000;

const isTyping = (target: EventTarget | null) =>
  isTypingIn(target instanceof HTMLElement ? target : null);

const insideAlert = (target: EventTarget | null) =>
  target instanceof Element && target.closest('[role="alertdialog"]') !== null;

export function useMailKeymap({
  context,
  canSend,
  canUndo,
  run,
}: {
  readonly context: Omit<KeyContext, "typing" | "sendable" | "undoable">;
  readonly canSend: () => boolean;
  readonly canUndo: () => boolean;
  readonly run: (id: CommandId) => void;
}) {
  const pending = useRef<string | undefined>(undefined);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || insideAlert(event.target)) {
      return;
    }
    const resolution = resolveKey(
      event,
      {
        ...context,
        typing: isTyping(event.target),
        sendable: canSend(),
        undoable: canUndo(),
      },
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
