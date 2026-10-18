import { createContext, use } from "react";
import type { CommandId } from "@/mail/keymap";

export const RunCommandContext = createContext<
  ((id: CommandId) => void) | null
>(null);

export function useRunCommand() {
  const run = use(RunCommandContext);
  if (!run) {
    throw new Error("useRunCommand must be used inside MailCommandsProvider");
  }
  return run;
}
