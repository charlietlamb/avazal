import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";
import type { CommandId } from "@/mail/commands/keymap";

export const RunCommandContext = createContext<
  ((id: CommandId) => void) | null
>(null);

export function useRunCommand() {
  const run = use(RunCommandContext);
  if (!run) {
    throw new MissingProvider({
      provider: "RunCommandContext",
      message: "useRunCommand needs a MailCommandsProvider",
    });
  }
  return run;
}
