import type { ThreadDetail } from "@avazal/schema/mail-ai";
import type { ReactNode } from "react";
import type { ListEntry } from "@/mail/list-entries";
import { useMailRoute } from "@/mail/mail-route";
import { useMailCommands } from "@/mail/use-mail-commands";
import { useMailKeymap } from "@/mail/use-mail-keymap";
import { useMailUi } from "@/mail/use-mail-ui";
import { RunCommandContext } from "@/mail/use-run-command";

export function MailCommandsProvider({
  children,
  detail,
  entries,
}: {
  readonly children: ReactNode;
  readonly detail: ThreadDetail | null;
  readonly entries: readonly ListEntry[];
}) {
  const { state, editor } = useMailUi();
  const { compose, threadId } = useMailRoute();
  const run = useMailCommands({ detail, entries });
  useMailKeymap({
    context: {
      composing: compose !== null,
      threadOpen: threadId !== null,
      menuOpen: state.overlay === "menu",
      helpOpen: state.overlay === "help",
    },
    canSend: () => editor.current?.canSend() ?? false,
    run,
  });
  return <RunCommandContext value={run}>{children}</RunCommandContext>;
}
