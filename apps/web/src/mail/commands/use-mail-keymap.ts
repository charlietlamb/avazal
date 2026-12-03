import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { isTypingIn } from "@avazal/ui/lib/keyboard/key-chord";
import { useEffect, useEffectEvent, useRef } from "react";
import { SEQUENCE_TIMEOUT_MS } from "@/keyboard/key-sequence";
import { useKeyboardSettings } from "@/keyboard/keyboard-store";
import { desktop } from "@/lib/desktop/desktop";
import { handledElsewhere } from "@/lib/input/owns-its-keys";
import {
  type CommandId,
  isCommandId,
  isOnControl,
  type KeyContext,
  menuCommands,
  resolveKey,
  runsIn,
} from "@/mail/commands/keymap";
import type { CommandVia } from "@/mail/commands/use-mail-commands";
import { usePaneCommandGate } from "@/panes/use-pane-command-gate";

const asElement = (target: EventTarget | null) =>
  target instanceof HTMLElement ? target : null;

export function useMailKeymap({
  context,
  canDraft,
  canFillGap,
  canSend,
  run,
}: {
  readonly context: Omit<
    KeyContext,
    "draftOpen" | "gapPending" | "onControl" | "typing" | "sendable"
  >;
  readonly canDraft: () => boolean;
  readonly canFillGap: () => boolean;
  readonly canSend: () => boolean;
  readonly run: (id: CommandId, via?: CommandVia) => void;
}) {
  const pending = useRef<
    { readonly prefix: string; readonly until: number } | undefined
  >(undefined);

  const contextAt = (target: EventTarget | null): KeyContext => ({
    ...context,
    draftOpen: canDraft(),
    gapPending: canFillGap(),
    onControl: isOnControl(asElement(target)),
    typing: isTypingIn(asElement(target)),
    sendable: canSend(),
  });

  const gate = usePaneCommandGate();
  const { ownsMenu } = gate;
  const keyboard = useKeyboardSettings();
  const onMenuCommand = useEffectEvent((id: string) => {
    if (gate.claims(id)) {
      return;
    }
    if (isCommandId(id) && runsIn(id, contextAt(document.activeElement))) {
      run(id, "menu");
    }
  });

  useKeymap(
    (event) => {
      const now = performance.now();
      const sequence = pending.current;
      const resolution = resolveKey(
        event,
        contextAt(event.target),
        sequence !== undefined && sequence.until > now
          ? sequence.prefix
          : undefined,
        desktop !== null
      );
      pending.current = undefined;
      if (resolution.kind === "none") {
        return false;
      }
      if (resolution.kind === "pending") {
        pending.current = {
          prefix: resolution.prefix,
          until: now + SEQUENCE_TIMEOUT_MS,
        };
        return true;
      }
      run(resolution.id);
      return true;
    },
    { ignore: handledElsewhere }
  );

  useEffect(() => {
    if (ownsMenu) {
      desktop?.invoke("setMenu", menuCommands()).catch(() => undefined);
    }
  }, [ownsMenu, keyboard]);

  useEffect(() => {
    const unsubscribe = desktop?.on("command", (id) => onMenuCommand(id));
    return () => unsubscribe?.();
  }, []);
}
