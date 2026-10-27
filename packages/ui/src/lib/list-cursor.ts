import { NEVER_CHANGES } from "@avazal/ui/lib/external-store";

export type CursorMove = "next" | "previous" | "first" | "last";

export const CURSOR_KEYS: Readonly<Partial<Record<string, CursorMove>>> = {
  ArrowDown: "next",
  ArrowUp: "previous",
  Home: "first",
  End: "last",
};

export interface CursorStore {
  readonly get: () => string | null;
  readonly subscribe: (listener: () => void) => () => void;
}

export interface WritableCursorStore extends CursorStore {
  readonly set: (id: string | null) => void;
}

export const STATIC_CURSOR: CursorStore = {
  get: () => null,
  subscribe: NEVER_CHANGES,
};

export const createCursorStore = (
  initial: string | null
): WritableCursorStore => {
  let cursor = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => cursor,
    set: (id) => {
      if (id === cursor) {
        return;
      }
      cursor = id;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

export const stepCursor = (
  ids: readonly string[],
  current: string | null,
  move: CursorMove
): string | null => {
  if (move === "first") {
    return ids.at(0) ?? null;
  }
  if (move === "last") {
    return ids.at(-1) ?? null;
  }
  const index = current === null ? -1 : ids.indexOf(current);
  if (index === -1) {
    return ids.at(0) ?? null;
  }
  const delta = move === "next" ? 1 : -1;
  return ids[Math.min(Math.max(index + delta, 0), ids.length - 1)] ?? null;
};
