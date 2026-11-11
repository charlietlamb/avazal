import { createContext, use, useLayoutEffect } from "react";

/* The id of the split pane a component renders in, or null in the main surface. */
export const PaneIdContext = createContext<string | null>(null);

export const usePaneId = () => use(PaneIdContext);

/* A surface whose own header carries the pane controls claims the pane's
   header slot, so the pane doesn't draw a second title row above it. */
export const PaneHeaderClaimContext = createContext<() => () => void>(
  () => () => undefined
);

/* Returns the pane id when the caller draws the pane controls itself. */
export function usePaneHeaderClaim() {
  const id = usePaneId();
  const claim = use(PaneHeaderClaimContext);
  /* Layout effect: the pane header goes before the first paint, not after. */
  useLayoutEffect(() => (id === null ? undefined : claim()), [id, claim]);
  return id;
}
