import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useCommandMenuOpen } from "@/command-menu/command-menu-state";
import { useShortcutsSheetOpen } from "@/keyboard/shortcuts-sheet-state";
import type { CommandId } from "@/mail/commands/keymap";
import { useMailCommands } from "@/mail/commands/use-mail-commands";
import { useMailKeymap } from "@/mail/commands/use-mail-keymap";
import { RunCommandContext } from "@/mail/commands/use-run-command";
import type { ListEntry } from "@/mail/list/list-entries";
import { useReadOnOpen } from "@/mail/reader/use-read-on-open";
import { useMailRoute } from "@/mail/state/mail-route";
import { isMenuOverlay } from "@/mail/state/mail-ui-state";
import { useDraftEditor, useMailUiSelect } from "@/mail/state/use-mail-ui";
import { useMailActions } from "@/mail/threads/mail-actions";
import { useTabMenuOpen } from "@/tabs/bar/tab-menu";

export function MailCommandsProvider({
  children,
  detail,
  entries,
  openUnread,
}: {
  readonly children: ReactNode;
  readonly detail: ThreadDetail | null;
  readonly entries: readonly ListEntry[];
  readonly openUnread: boolean;
}) {
  const overlay = useMailUiSelect((state) => state.overlay);
  const sheetOpen = useShortcutsSheetOpen();
  const commandMenuOpen = useCommandMenuOpen();
  const tabMenuOpen = useTabMenuOpen();
  const editor = useDraftEditor();
  const { undoSend } = useMailActions();
  const { compose, sendId, threadId } = useMailRoute();
  const run = useMailCommands({ detail, entries });
  const latestRun = useRef(run);
  useLayoutEffect(() => {
    latestRun.current = run;
  }, [run]);
  const [stableRun] = useState(() => (id: CommandId) => latestRun.current(id));
  useReadOnOpen(threadId, openUnread);
  useMailKeymap({
    context: {
      composing: compose !== null,
      threadOpen: threadId !== null,
      menuOpen: commandMenuOpen || tabMenuOpen || isMenuOverlay(overlay),
      helpOpen: sheetOpen,
      scheduledOpen: sendId !== null && compose === null,
    },
    canDraft: () => editor.current !== null,
    canFillGap: () => editor.current?.gapPending() ?? false,
    canSend: () => editor.current?.canSend() ?? false,
    canUndo: undoSend.available,
    run,
  });
  return <RunCommandContext value={stableRun}>{children}</RunCommandContext>;
}
