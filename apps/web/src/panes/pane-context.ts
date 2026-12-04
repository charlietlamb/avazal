import { createContext, use, useLayoutEffect, useMemo, useState } from "react";
import {
  createStore,
  type ExternalStore,
  useStore,
} from "@/lib/storage/external-store";

export const PaneIdContext = createContext<string | null>(null);

export const usePaneId = () => use(PaneIdContext);

export interface PaneHeaderSlot {
  readonly claim: () => () => void;
  readonly claims: ExternalStore<number>;
  readonly id: string;
}

export const PaneHeaderContext = createContext<PaneHeaderSlot | null>(null);

export const useInPaneCard = () => use(PaneHeaderContext) !== null;

export type PaneBarPart = "full" | "lead" | "aside";

export const PaneBarPartContext = createContext<PaneBarPart>("full");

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

export function usePaneHeaderClaim(enabled = true) {
  const context = use(PaneHeaderContext);
  const header = enabled ? context : null;
  useLayoutEffect(() => header?.claim(), [header]);
  return header?.id ?? null;
}
