import { useEffect, useEffectEvent, useRef } from "react";
import {
  type CommandId,
  isOnControl,
  isTypingIn,
  type KeyContext,
  resolveKey,
} from "@/mail/keymap";

const SEQUENCE_TIMEOUT_MS = 1000;

const asElement = (target: EventTarget | null) =>
  target instanceof HTMLElement ? target : null;

const OWNS_ITS_KEYS = '[role="alertdialog"], [role="menu"], [role="listbox"]';

const ownsItsKeys = (target: EventTarget | null) =>
  target instanceof Element && target.closest(OWNS_ITS_KEYS) !== null;

export function useMailKeymap({
  context,
  canDraft,
  canFillGap,
  canSend,
  canUndo,
  run,
}: {
  readonly context: Omit<
    KeyContext,
    | "draftOpen"
    | "gapPending"
    | "onControl"
    | "typing"
    | "sendable"
    | "undoable"
  >;
  readonly canDraft: () => boolean;
  readonly canFillGap: () => boolean;
  readonly canSend: () => boolean;
  readonly canUndo: () => boolean;
  readonly run: (id: CommandId) => void;
}) {
  const pending = useRef<string | undefined>(undefined);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || ownsItsKeys(event.target)) {
      return;
    }
    const resolution = resolveKey(
      event,
      {
        ...context,
        draftOpen: canDraft(),
        gapPending: canFillGap(),
        onControl: isOnControl(asElement(event.target)),
        typing: isTypingIn(asElement(event.target)),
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
