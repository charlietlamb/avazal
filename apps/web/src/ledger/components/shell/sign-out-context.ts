import { createContext } from "react";

interface SignOutAction {
  readonly failed: boolean;
  readonly isPending: boolean;
  readonly run: () => void;
}

export const SignOutContext = createContext<SignOutAction | null>(null);
