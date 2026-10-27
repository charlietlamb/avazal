import type { ListController } from "@avazal/ui/lib/list-context";
import {
  CURSOR_KEYS,
  createCursorStore,
  stepCursor,
} from "@avazal/ui/lib/list-cursor";
import { useLayoutEffect, useRef, useState } from "react";

const INTERACTIVE = "a, button, input, select, textarea, [contenteditable]";

const isInteractive = (target: EventTarget) =>
  target instanceof Element && target.closest(INTERACTIVE) !== null;

const isTyping = (target: EventTarget) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT");

interface ListCursorOptions {
  readonly ids: readonly string[];
  readonly initial?: string | null;
  readonly onActivate?: (id: string) => void;
  readonly reveal?: (id: string) => void;
}

export function useListCursor({
  ids,
  initial = null,
  onActivate,
  reveal,
}: ListCursorOptions): ListController {
  const latest = useRef({ ids, onActivate, reveal });

  useLayoutEffect(() => {
    latest.current = { ids, onActivate, reveal };
  });

  const [controller] = useState<ListController>(() => {
    const cursor = createCursorStore(initial);
    let list: HTMLUListElement | null = null;

    const findRow = (id: string) =>
      list?.querySelector<HTMLElement>(`[data-list-row="${CSS.escape(id)}"]`) ??
      null;

    const focusRow = (id: string) => {
      if (findRow(id) === null) {
        latest.current.reveal?.(id);
      }
      const row = findRow(id);
      const target = row?.querySelector<HTMLElement>("[data-row-link]") ?? row;
      target?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    };

    const activate = (id: string) => latest.current.onActivate?.(id);

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.target === null ||
        isTyping(event.target)
      ) {
        return;
      }
      const move = CURSOR_KEYS[event.key];
      if (move !== undefined) {
        const next = stepCursor(latest.current.ids, cursor.get(), move);
        event.preventDefault();
        if (next !== null) {
          cursor.set(next);
          focusRow(next);
        }
        return;
      }
      const current = cursor.get();
      if (
        event.key === "Enter" &&
        current !== null &&
        !isInteractive(event.target)
      ) {
        event.preventDefault();
        activate(current);
      }
    };

    const listRef = (node: HTMLUListElement | null) => {
      list = node;
      node?.addEventListener("keydown", onKeyDown);
      return () => {
        node?.removeEventListener("keydown", onKeyDown);
        list = null;
      };
    };

    return {
      actions: { activate, setCursor: cursor.set },
      meta: { listRef },
      state: { cursor },
    };
  });

  return controller;
}
