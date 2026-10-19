import { createContext } from "react";
import type { CommandId } from "@/mail/keymap";

export const RunCommandContext = createContext<
  ((id: CommandId) => void) | null
>(null);
