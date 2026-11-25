import { createContext, use, useLayoutEffect, useMemo, useState } from "react";
import {
  createStore,
  type ExternalStore,
  useStore,
} from "@/lib/storage/external-store";

/* The id of the split pane a component renders in, or null in the main surface. */
export const PaneIdContext = createContext<string | null>(null);

export const usePaneId = () => use(PaneIdContext);

/* The card whose header a surface draws: every split pane, and the main card
   while panes share the grid with it. */
export interface PaneHeaderSlot {
  readonly claim: () => () => void;
  readonly claims: ExternalStore<number>;
  readonly id: string;
}

export const PaneHeaderContext = createContext<PaneHeaderSlot | null>(null);

export const useInPaneCard = () => use(PaneHeaderContext) !== null;

/* A surface beside a thread shares the card's bar with it: the surface keeps
   back and forward, the thread the pane controls, and the thread takes both
   once the window is too narrow to show the surface (SidePane's max-lg). */
export type PaneBarPart = "full" | "lead" | "aside";

export const PaneBarPartContext = createContext<PaneBarPart>("full");

/* Claims live in a store so only the header reacts, never the card's content. */
export function usePaneHeaderSlot(id: string): PaneHeaderSlot {
  const [claims] = useState(() => createStore(0));
  return useMemo(
    () => ({
      id,
      claims,
      claim: () => {
        claims.set(claims.get() + 1);
        return () => claims.set(claims.get() - 1);
      },
    }),
    [id, claims]
  );
}

export const useHeaderClaimed = (slot: PaneHeaderSlot) =>
  useStore(slot.claims, (count) => count > 0);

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
