import { createContext } from "react";

export const DialogPresenceContext = createContext<{
  readonly open: boolean;
  readonly onExited: () => void;
} | null>(null);
