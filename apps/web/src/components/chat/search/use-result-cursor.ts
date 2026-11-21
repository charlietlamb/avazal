import type { ListController } from "@avazal/ui/lib/state/list-context";
import { type KeyboardEvent, type RefObject, useState } from "react";

const ROW = "[data-list-row]";
const STEP: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

const cursorStore = () => {
  let current: string | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (next: string | null) => {
      if (next === current) {
        return;
      }
      current = next;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

const nextIndex = (at: number, step: number, count: number) => {
  if (at === -1) {
    return step > 0 ? 0 : count - 1;
  }
  const next = at + step;
  return next < 0 ? -1 : Math.min(next, count - 1);
};

export function useResultCursor(scope: RefObject<HTMLElement | null>) {
  const [cursor] = useState(cursorStore);
  const rows = () => [
    ...(scope.current?.querySelectorAll<HTMLElement>(ROW) ?? []),
  ];
  const rowOf = (id: string | null) =>
    rows().find((row) => row.dataset.listRow === id);
  const activate = (id: string) => {
    rowOf(id)?.querySelector<HTMLElement>("[data-row-link]")?.click();
  };
  const [controller] = useState<ListController>(() => ({
    actions: { activate, setCursor: cursor.set },
    meta: {},
    state: { cursor },
  }));

  const move = (step: number) => {
    const ids = rows().map((row) => row.dataset.listRow ?? null);
    const next = ids[nextIndex(ids.indexOf(cursor.get()), step, ids.length)];
    cursor.set(next ?? null);
    rowOf(next ?? null)?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step = STEP[event.key];
    if (step !== undefined) {
      event.preventDefault();
      move(step);
      return true;
    }
    const active = cursor.get();
    if (event.key === "Enter" && active !== null && rowOf(active)) {
      event.preventDefault();
      activate(active);
      return true;
    }
    return false;
  };

  return { controller, onKeyDown, reset: () => cursor.set(null) };
}

export type ResultCursor = ReturnType<typeof useResultCursor>;
