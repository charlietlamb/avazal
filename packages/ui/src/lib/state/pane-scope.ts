import { createContext, use } from "react";

export interface PaneScope {
  readonly focused: () => boolean;
  readonly inPane: boolean;
}

const WINDOW_SCOPE: PaneScope = { inPane: false, focused: () => true };

export const PaneScopeContext = createContext<PaneScope>(WINDOW_SCOPE);

export const usePaneScope = () => use(PaneScopeContext);
