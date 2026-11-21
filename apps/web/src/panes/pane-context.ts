import {
  createContext,
  use,
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";

/* The id of the split pane a component renders in, or null in the main surface. */
export const PaneIdContext = createContext<string | null>(null);

export const usePaneId = () => use(PaneIdContext);

/* The card whose header a surface draws: every split pane, and the main card
   while panes share the grid with it. */
export const PaneHeaderContext = createContext<{
  readonly id: string;
  readonly claim: () => () => void;
} | null>(null);

export const useInPaneCard = () => use(PaneHeaderContext) !== null;

/* A surface beside a thread shares the card's bar with it: the surface keeps
   back and forward, the thread the pane controls, and the thread takes both
   once the window is too narrow to show the surface (SidePane's max-lg). */
export type PaneBarPart = "full" | "lead" | "aside";

export const PaneBarPartContext = createContext<PaneBarPart>("full");

export function usePaneHeaderSlot(id: string) {
  const [claims, setClaims] = useState(0);
  const claim = useCallback(() => {
    setClaims((count) => count + 1);
    return () => setClaims((count) => count - 1);
  }, []);
  const header = useMemo(() => ({ id, claim }), [id, claim]);
  return { claimed: claims > 0, header };
}

/* A surface whose own header carries the pane controls claims the card's
   header slot, so the card doesn't draw a second title row above it.
   Returns the card id when the caller draws the pane controls itself. */
export function usePaneHeaderClaim(enabled = true) {
  const context = use(PaneHeaderContext);
  const header = enabled ? context : null;
  /* Layout effect: the pane header goes before the first paint, not after. */
  useLayoutEffect(() => header?.claim(), [header]);
  return header?.id ?? null;
}
