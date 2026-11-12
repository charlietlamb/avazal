import { createContext, use } from "react";

export interface PaneScope {
  /* Read at event time so window-level keymaps only fire in the focused pane. */
  readonly focused: () => boolean;
  /* True inside a split pane: the surface renders without its own sidebar and chrome. */
  readonly inPane: boolean;
}

const WINDOW_SCOPE: PaneScope = { inPane: false, focused: () => true };

export const PaneScopeContext = createContext<PaneScope>(WINDOW_SCOPE);

export const usePaneScope = () => use(PaneScopeContext);
