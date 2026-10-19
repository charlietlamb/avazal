import type { ThreadDetail } from "@avazal/schema/mail-ai";
import type { ReactNode } from "react";
import { useMailRoute } from "@/mail/mail-route";
import { useMailCommands } from "@/mail/use-mail-commands";
import { useMailKeymap } from "@/mail/use-mail-keymap";
import { useMailUi } from "@/mail/use-mail-ui";
import { RunCommandContext } from "@/mail/use-run-command";

export function MailCommandsProvider({
  children,
  detail,
  threads,
}: {
  readonly children: ReactNode;
  readonly detail: ThreadDetail | null;
  readonly threads: readonly { readonly id: string }[];
}) {
  const { state, editor } = useMailUi();
  const { threadId } = useMailRoute();
  const run = useMailCommands({ detail, threads });
  useMailKeymap({
    context: {
      composing: false,
      threadOpen: threadId !== null,
      menuOpen: state.overlay === "menu",
      helpOpen: state.overlay === "help",
    },
    canSend: () => editor.current?.canSend() ?? false,
    run,
  });
  return <RunCommandContext value={run}>{children}</RunCommandContext>;
}
