import { createContext } from "react";

interface SignOutAction {
  readonly isPending: boolean;
  readonly run: () => void;
  readonly showRecovery: boolean;
}

export const SignOutContext = createContext<SignOutAction | null>(null);
