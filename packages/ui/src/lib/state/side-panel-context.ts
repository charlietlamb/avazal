import { createContext } from "react";

export const SidePanelContext = createContext<() => void>(() => undefined);
