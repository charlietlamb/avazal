import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useCommandMenuOpen } from "@/command-menu/command-menu-state";
import type { CommandId } from "@/mail/keymap";
import type { ListEntry } from "@/mail/list-entries";
import { useMailActions } from "@/mail/mail-actions";
import { useMailRoute } from "@/mail/mail-route";
import { isMenuOverlay } from "@/mail/mail-ui-state";
import { useMailCommands } from "@/mail/use-mail-commands";
import { useMailKeymap } from "@/mail/use-mail-keymap";
import { useDraftEditor, useMailUiSelect } from "@/mail/use-mail-ui";
import { useReadOnOpen } from "@/mail/use-read-on-open";
import { RunCommandContext } from "@/mail/use-run-command";
import { useTabMenuOpen } from "@/tabs/tab-menu";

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
      helpOpen: overlay === "help",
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
