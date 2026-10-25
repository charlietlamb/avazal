import { useEffect, useEffectEvent, useRef } from "react";
import { desktop } from "@/lib/desktop";
import {
  type CommandId,
  isCommandId,
  isOnControl,
  isTypingIn,
  type KeyContext,
  menuCommands,
  resolveKey,
  runsIn,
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

  const contextAt = (target: EventTarget | null): KeyContext => ({
    ...context,
    draftOpen: canDraft(),
    gapPending: canFillGap(),
    onControl: isOnControl(asElement(target)),
    typing: isTypingIn(asElement(target)),
    sendable: canSend(),
    undoable: canUndo(),
  });

  const onMenuCommand = useEffectEvent((id: string) => {
    if (isCommandId(id) && runsIn(id, contextAt(document.activeElement))) {
      run(id);
    }
  });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || ownsItsKeys(event.target)) {
      return;
    }
    const resolution = resolveKey(
      event,
      contextAt(event.target),
      pending.current,
      desktop !== null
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
    if (!desktop) {
      return;
    }
    desktop.invoke("setMenu", menuCommands());
    return desktop.on("command", (id) => onMenuCommand(id));
  }, []);

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => {
      window.removeEventListener("keydown", listener);
      clearTimeout(timeout.current);
    };
  }, []);
}
