import type { ReactNode } from "react";
import { useMailCommands } from "@/mail/use-mail-commands";
import { useMailKeyContext } from "@/mail/use-mail-key-context";
import { useMailKeymap } from "@/mail/use-mail-keymap";
import { RunCommandContext } from "@/mail/use-run-command";

export function MailCommandsProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { context, route, threads } = useMailKeyContext();
  const run = useMailCommands({ route, threads });
  useMailKeymap(context, run);
  return <RunCommandContext value={run}>{children}</RunCommandContext>;
}
